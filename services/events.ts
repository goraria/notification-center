import { pool } from "@/database";
import { ServiceError } from "@/lib/errors";
import type { GorthApplication } from "@/lib/constants";
import type { PublishEventInput } from "@/schemas/events";

export async function rawPublishEvent(
  input: PublishEventInput,
  application: GorthApplication,
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (input.recipientProfile) {
      // Never merge identities by email or overwrite an existing subject.
      // Normal user authentication refreshes this cache from SSO on first use.
      await client.query(
        `INSERT INTO users(external_user_id,name,email) VALUES($1,$2,$3)
         ON CONFLICT(external_user_id) DO NOTHING`,
        [
          input.recipientExternalUserId,
          input.recipientProfile.name,
          input.recipientProfile.email,
        ],
      );
    }
    const recipient = await client.query(
      "SELECT id FROM users WHERE external_user_id=$1",
      [input.recipientExternalUserId],
    );
    const userId = recipient.rows[0]?.id;
    if (!userId) throw new ServiceError("recipient_not_registered", 404);
    const notification = await client.query(
      `INSERT INTO notifications
      (recipient_user_id,application,notification_type,title,body,action_url,priority,actor_external_user_id,resource_type,resource_id,payload,deduplication_key,expires_at,archived_at)
      VALUES ($1,$2::text,$3::text,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,
        CASE WHEN EXISTS (SELECT 1 FROM notification_preferences p WHERE p.user_id=$1 AND p.application=$2::text
          AND p.notification_type IN ($3::text,'*') AND p.channel='in_app' AND (NOT p.enabled OR p.muted_until>now()))
        OR EXISTS (SELECT 1 FROM notification_unsubscriptions u WHERE u.user_id=$1 AND u.application=$2::text
          AND (u.notification_type IS NULL OR u.notification_type=$3::text) AND (u.channel IS NULL OR u.channel='in_app')
          AND u.revoked_at IS NULL AND (u.expires_at IS NULL OR u.expires_at>now()))
        THEN now() ELSE NULL END)
      ON CONFLICT (recipient_user_id,application,deduplication_key) DO NOTHING RETURNING id`,
      [
        userId,
        application,
        input.type,
        input.title,
        input.body,
        input.actionUrl,
        input.priority,
        input.actorExternalUserId,
        input.resourceType,
        input.resourceId,
        JSON.stringify(input.payload ?? {}),
        input.deduplicationKey,
        input.expiresAt,
      ],
    );
    if (!notification.rows[0]) {
      const existing = await client.query(
        "SELECT id FROM notifications WHERE recipient_user_id=$1 AND application=$2 AND deduplication_key=$3",
        [userId, application, input.deduplicationKey],
      );
      await client.query("COMMIT");
      return { id: existing.rows[0].id, reused: true };
    }
    const id = notification.rows[0].id;
    await client.query(
      `INSERT INTO notification_deliveries (notification_id,endpoint_id,channel,provider)
      SELECT $1,e.id,e.channel,e.provider FROM notification_endpoints e
      WHERE e.user_id=$2 AND e.is_verified AND e.verified_at IS NOT NULL AND e.is_enabled AND e.channel=ANY($3::delivery_channel[])
      AND NOT EXISTS (SELECT 1 FROM notification_preferences p WHERE p.user_id=$2 AND p.application=$4
        AND p.notification_type IN ($5,'*') AND p.channel=e.channel AND (NOT p.enabled OR p.muted_until>now()))
      AND NOT EXISTS (SELECT 1 FROM notification_unsubscriptions u WHERE u.user_id=$2 AND u.application=$4
        AND (u.notification_type IS NULL OR u.notification_type=$5) AND (u.channel IS NULL OR u.channel=e.channel)
        AND u.revoked_at IS NULL AND (u.expires_at IS NULL OR u.expires_at>now()))`,
      [id, userId, [...new Set(input.channels)], application, input.type],
    );
    await client.query("COMMIT");
    return { id, reused: false };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
