import { and, count, desc, eq, gt, isNotNull, isNull, or } from "drizzle-orm";

import { database } from "@/database";
import { notificationsTable } from "@/database/schema";
import { ServiceError } from "@/lib/errors";
import type {
  CreateNotificationInput,
  ListNotificationsInput,
} from "@/schemas/notifications";
import type { AuthContext } from "@/utils/interface";

export async function rawListNotifications(
  input: ListNotificationsInput,
  auth: AuthContext,
) {
  const filters = [
    eq(notificationsTable.recipientUserId, auth.user.id),
    eq(notificationsTable.application, auth.application),
    or(isNull(notificationsTable.expiresAt), gt(notificationsTable.expiresAt, new Date()))!,
  ];

  if (input.unread === true) filters.push(isNull(notificationsTable.readAt));
  if (input.unread === false)
    filters.push(isNotNull(notificationsTable.readAt));
  if (input.archived === true)
    filters.push(isNotNull(notificationsTable.archivedAt));
  if (input.archived !== true)
    filters.push(isNull(notificationsTable.archivedAt));
  if (input.type)
    filters.push(eq(notificationsTable.notificationType, input.type));

  const where = and(...filters);
  const [items, totals] = await Promise.all([
    database
      .select()
      .from(notificationsTable)
      .where(where)
      .orderBy(desc(notificationsTable.createdAt))
      .limit(input.limit)
      .offset(input.offset),
    database.select({ total: count() }).from(notificationsTable).where(where),
  ]);
  const total = Number(totals[0]?.total ?? 0);

  return {
    data: items,
    pagination: {
      limit: input.limit,
      offset: input.offset,
      total,
      hasMore: input.offset + items.length < total,
    },
  };
}

export async function rawCountUnreadNotifications(auth: AuthContext) {
  const [result] = await database
    .select({ total: count() })
    .from(notificationsTable)
    .where(
      and(
        eq(notificationsTable.recipientUserId, auth.user.id),
        eq(notificationsTable.application, auth.application),
        isNull(notificationsTable.readAt),
        isNull(notificationsTable.archivedAt),
        or(isNull(notificationsTable.expiresAt), gt(notificationsTable.expiresAt, new Date())),
      ),
    );

  return { count: Number(result?.total ?? 0) };
}

export async function rawCreateNotification(
  input: CreateNotificationInput,
  auth: AuthContext,
) {
  const [notification] = await database
    .insert(notificationsTable)
    .values({
      recipientUserId: auth.user.id,
      application: auth.application,
      notificationType: input.type,
      actorExternalUserId: auth.user.externalUserId,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      title: input.title,
      body: input.body,
      actionUrl: input.actionUrl,
      priority: input.priority,
      payload: input.payload,
      deduplicationKey: input.deduplicationKey,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    })
    .onConflictDoNothing()
    .returning();

  if (notification) return notification;

  if (input.deduplicationKey) {
    const [existing] = await database
      .select()
      .from(notificationsTable)
      .where(
        and(
          eq(notificationsTable.application, auth.application),
          eq(notificationsTable.recipientUserId, auth.user.id),
          eq(notificationsTable.deduplicationKey, input.deduplicationKey),
        ),
      )
      .limit(1);
    if (existing) return existing;
  }

  throw new ServiceError("notification_create_conflict", 409);
}

export async function rawMarkNotificationsRead(
  id: string | undefined,
  auth: AuthContext,
) {
  const filters = [
    eq(notificationsTable.recipientUserId, auth.user.id),
    eq(notificationsTable.application, auth.application),
    isNull(notificationsTable.readAt),
  ];
  if (id) filters.push(eq(notificationsTable.id, id));

  const rows = await database
    .update(notificationsTable)
    .set({ readAt: new Date(), updatedAt: new Date() })
    .where(and(...filters))
    .returning({ id: notificationsTable.id });

  if (id && rows.length === 0)
    throw new ServiceError("notification_not_found", 404);
  return { updated: rows.length };
}

export async function rawArchiveNotification(id: string, auth: AuthContext) {
  const [notification] = await database
    .update(notificationsTable)
    .set({ archivedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(notificationsTable.id, id),
        eq(notificationsTable.recipientUserId, auth.user.id),
        eq(notificationsTable.application, auth.application),
      ),
    )
    .returning();

  if (!notification) throw new ServiceError("notification_not_found", 404);
  return notification;
}

export async function rawDeleteNotification(id: string, auth: AuthContext) {
  const [notification] = await database
    .delete(notificationsTable)
    .where(
      and(
        eq(notificationsTable.id, id),
        eq(notificationsTable.recipientUserId, auth.user.id),
        eq(notificationsTable.application, auth.application),
      ),
    )
    .returning({ id: notificationsTable.id });

  if (!notification) throw new ServiceError("notification_not_found", 404);
}
