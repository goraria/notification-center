import { and, desc, eq, gt, inArray, isNotNull, isNull, lt, lte, notExists, or, sql } from "drizzle-orm";
import { database } from "@/database";
import {
  notificationDeliveriesTable as deliveries,
  notificationDeliveryAttemptsTable as attempts,
  notificationEndpointsTable as endpoints,
  notificationPreferencesTable as preferences,
  notificationUnsubscriptionsTable as unsubscriptions,
  notificationsTable as notifications,
} from "@/database/schema";
import { ServiceError } from "@/lib/errors";
import { type AuthContext } from "@/utils/interface";
import { sendDelivery } from "@/lib/delivery";

const expired = sql`now()`;
const attemptLimit = sql`coalesce((${deliveries.metadata}->>'retryBase')::int,0)+5`;
const retryStatus = sql`case when ${deliveries.attemptCount} >= ${attemptLimit} then 'failed'::delivery_status else 'pending'::delivery_status end`;

export async function rawListDeliveriesManagement(limit: number, offset: number, auth: AuthContext) {
  const rows = await database.select({
    id: deliveries.id, notificationId: deliveries.notificationId, channel: deliveries.channel,
    status: deliveries.status, attemptCount: deliveries.attemptCount, scheduledAt: deliveries.scheduledAt,
    sentAt: deliveries.sentAt, lastError: deliveries.lastError, total: sql<number>`count(*) over()::int`,
  }).from(deliveries).innerJoin(notifications, eq(notifications.id, deliveries.notificationId))
    .where(and(eq(notifications.recipientUserId, auth.user.id), eq(notifications.application, auth.application)))
    .orderBy(desc(deliveries.createdAt), deliveries.id).limit(limit).offset(offset);
  const total = rows[0]?.total ?? 0;
  return {
    data: rows.map(({ total: _total, ...row }) => row),
    pagination: { total, limit, offset, hasMore: offset + rows.length < total },
  };
}

export async function rawRetryDeliveryManagement(id: string, auth: AuthContext) {
  const [row] = await database.update(deliveries).set({
    status: "pending", metadata: sql`${deliveries.metadata} || jsonb_build_object('retryBase', ${deliveries.attemptCount})`,
    lastError: null, failedAt: null, scheduledAt: expired, updatedAt: expired,
  }).from(notifications).where(and(
    eq(deliveries.id, id), eq(deliveries.notificationId, notifications.id),
    eq(notifications.recipientUserId, auth.user.id), eq(notifications.application, auth.application),
    eq(deliveries.status, "failed"), isNull(notifications.archivedAt),
    or(isNull(notifications.expiresAt), gt(notifications.expiresAt, expired)),
  )).returning({ id: deliveries.id });
  if (!row) throw new ServiceError("delivery_not_retryable", 409);
  return row;
}

/** At-least-once delivery. SMTP cannot guarantee exactly-once after process/network failure. */
export async function rawDeliverNextNotification() {
  await database.update(deliveries).set({
    status: retryStatus, lastError: "worker_lease_expired", updatedAt: expired,
  }).where(and(eq(deliveries.status, "processing"), lt(deliveries.updatedAt, sql`now()-interval '5 minutes'`)));

  const pending = database.select({ id: deliveries.id }).from(deliveries)
    .where(and(eq(deliveries.status, "pending"), lte(deliveries.scheduledAt, expired), lt(deliveries.attemptCount, attemptLimit)))
    .orderBy(deliveries.scheduledAt, deliveries.id).limit(1).for("update", { skipLocked: true });
  const [delivery] = await database.update(deliveries).set({
    status: "processing", attemptCount: sql`${deliveries.attemptCount}+1`, updatedAt: expired,
  }).where(inArray(deliveries.id, pending)).returning();
  if (!delivery) return { processed: 0 };
  const attempt = delivery.attemptCount;
  const owned = and(eq(deliveries.id, delivery.id), eq(deliveries.status, "processing"), eq(deliveries.attemptCount, attempt));
  try {
    const muted = database.select({ userId: preferences.userId }).from(preferences).where(and(
      eq(preferences.userId, notifications.recipientUserId), eq(preferences.application, notifications.application),
      or(eq(preferences.notificationType, notifications.notificationType), eq(preferences.notificationType, "*")),
      eq(preferences.channel, delivery.channel), or(eq(preferences.enabled, false), gt(preferences.mutedUntil, expired)),
    ));
    const unsubscribed = database.select({ id: unsubscriptions.id }).from(unsubscriptions).where(and(
      eq(unsubscriptions.userId, notifications.recipientUserId), eq(unsubscriptions.application, notifications.application),
      or(isNull(unsubscriptions.notificationType), eq(unsubscriptions.notificationType, notifications.notificationType)),
      or(isNull(unsubscriptions.channel), eq(unsubscriptions.channel, delivery.channel)),
      isNull(unsubscriptions.revokedAt), or(isNull(unsubscriptions.expiresAt), gt(unsubscriptions.expiresAt, expired)),
    ));
    const [record] = await database.select({
      title: notifications.title, body: notifications.body, address: endpoints.address,
      isEnabled: endpoints.isEnabled, isVerified: endpoints.isVerified,
    }).from(notifications).innerJoin(endpoints, and(
      eq(endpoints.id, sql`${delivery.endpointId}::uuid`), eq(endpoints.userId, notifications.recipientUserId),
    )).where(and(
      eq(notifications.id, delivery.notificationId), isNotNull(endpoints.verifiedAt), isNull(notifications.archivedAt),
      or(isNull(notifications.expiresAt), gt(notifications.expiresAt, expired)),
      notExists(muted), notExists(unsubscribed),
    ));
    if (!record || !record.isEnabled || !record.isVerified) {
      await database.update(deliveries).set({ status: "cancelled", updatedAt: expired }).where(owned);
      return { processed: 1, status: "cancelled" };
    }
    const messageId = await sendDelivery({
      id: delivery.id, channel: delivery.channel, address: record.address, title: record.title, body: record.body,
    });
    await database.transaction(async (tx) => {
      await tx.insert(attempts).values({
        deliveryId: delivery.id, attemptNumber: attempt, status: "sent", providerReference: messageId, finishedAt: expired,
      }).onConflictDoNothing();
      await tx.update(deliveries).set({
        status: "sent", providerMessageId: messageId, sentAt: expired, lastError: null, updatedAt: expired,
      }).where(owned);
    });
    return { processed: 1, status: "sent" };
  } catch {
    // Never persist raw SMTP/provider exceptions: they may contain credentials/addresses.
    await database.insert(attempts).values({
      deliveryId: delivery.id, attemptNumber: attempt, status: "failed", errorCode: "delivery_failed", finishedAt: expired,
    }).onConflictDoNothing();
    await database.update(deliveries).set({
      status: retryStatus, lastError: "delivery_failed",
      scheduledAt: sql`now()+make_interval(secs=>least(3600,30*power(2,${deliveries.attemptCount})::int))`,
      updatedAt: expired,
    }).where(owned);
    return { processed: 1, status: "retry_or_failed" };
  }
}
