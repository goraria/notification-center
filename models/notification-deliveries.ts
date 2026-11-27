import { pool } from "@/database"
import { ServiceError } from "@/lib/errors"
import { type AuthContext } from "@/utils/interface"
import { sendDelivery } from "@/lib/delivery"

export async function rawListDeliveriesManagement(
  limit: number,
  offset: number,
  auth: AuthContext,
) {
  const { rows } = await pool.query(
    `SELECT d.id,d.notification_id AS "notificationId",d.channel,d.status,d.attempt_count AS "attemptCount",d.scheduled_at AS "scheduledAt",
    d.sent_at AS "sentAt",d.last_error AS "lastError",count(*) OVER()::int AS total
    FROM notification_deliveries d JOIN notifications n ON n.id=d.notification_id
    WHERE n.recipient_user_id=$1 AND n.application=$2 ORDER BY d.created_at DESC,d.id LIMIT $3 OFFSET $4`,
    [auth.user.id, auth.application, limit, offset],
  );
  const total = rows[0]?.total ?? 0;
  return {
    data: rows.map(({ total: _total, ...row }) => row),
    pagination: { total, limit, offset, hasMore: offset + rows.length < total },
  };
}
export async function rawRetryDeliveryManagement(id: string, auth: AuthContext) {
  const result = await pool.query(
    `UPDATE notification_deliveries d SET status='pending',metadata=d.metadata||jsonb_build_object('retryBase',d.attempt_count),last_error=NULL,failed_at=NULL,scheduled_at=now(),updated_at=now()
    FROM notifications n WHERE d.id=$1 AND d.notification_id=n.id AND n.recipient_user_id=$2 AND n.application=$3
    AND d.status='failed' AND n.archived_at IS NULL AND (n.expires_at IS NULL OR n.expires_at>now()) RETURNING d.id`,
    [id, auth.user.id, auth.application],
  );
  if (!result.rows[0]) throw new ServiceError("delivery_not_retryable", 409);
  // Keep attempt numbers monotonic so lease fencing and attempt history survive retries.
  return result.rows[0];
}

/** At-least-once delivery. SMTP cannot guarantee exactly-once after process/network failure. */
export async function rawDeliverNextNotification() {
  await pool.query(`UPDATE notification_deliveries SET status=CASE WHEN attempt_count>=coalesce((metadata->>'retryBase')::int,0)+5 THEN 'failed'::delivery_status ELSE 'pending'::delivery_status END,
    last_error='worker_lease_expired',updated_at=now() WHERE status='processing' AND updated_at<now()-interval '5 minutes'`);
  const claimed =
    await pool.query(`UPDATE notification_deliveries SET status='processing',attempt_count=attempt_count+1,updated_at=now()
    WHERE id=(SELECT id FROM notification_deliveries WHERE status='pending' AND scheduled_at<=now() AND attempt_count<coalesce((metadata->>'retryBase')::int,0)+5
      ORDER BY scheduled_at,id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`);
  const delivery = claimed.rows[0];
  if (!delivery) return { processed: 0 };
  const attempt = delivery.attempt_count;
  try {
    const { rows } = await pool.query(
      `SELECT n.*,e.address,e.is_enabled,e.is_verified FROM notifications n
      JOIN notification_endpoints e ON e.id=$2 AND e.user_id=n.recipient_user_id WHERE n.id=$1
      AND e.verified_at IS NOT NULL AND n.archived_at IS NULL AND (n.expires_at IS NULL OR n.expires_at>now())
      AND NOT EXISTS (SELECT 1 FROM notification_preferences p WHERE p.user_id=n.recipient_user_id AND p.application=n.application
        AND p.notification_type IN (n.notification_type,'*') AND p.channel=$3 AND (NOT p.enabled OR p.muted_until>now()))
      AND NOT EXISTS (SELECT 1 FROM notification_unsubscriptions u WHERE u.user_id=n.recipient_user_id AND u.application=n.application
        AND (u.notification_type IS NULL OR u.notification_type=n.notification_type) AND (u.channel IS NULL OR u.channel=$3)
        AND u.revoked_at IS NULL AND (u.expires_at IS NULL OR u.expires_at>now()))`,
      [delivery.notification_id, delivery.endpoint_id, delivery.channel],
    );
    const record = rows[0];
    if (!record || !record.is_enabled || !record.is_verified) {
      await pool.query(
        "UPDATE notification_deliveries SET status='cancelled',updated_at=now() WHERE id=$1 AND status='processing' AND attempt_count=$2",
        [delivery.id, attempt],
      );
      return { processed: 1, status: "cancelled" };
    }
    const messageId = await sendDelivery({
      id: delivery.id,
      channel: delivery.channel,
      address: record.address,
      title: record.title,
      body: record.body,
    });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO notification_delivery_attempts (delivery_id,attempt_number,status,provider_reference,finished_at) VALUES ($1,$2,'sent',$3,now()) ON CONFLICT DO NOTHING",
        [delivery.id, attempt, messageId],
      );
      await client.query(
        "UPDATE notification_deliveries SET status='sent',provider_message_id=$3,sent_at=now(),last_error=NULL,updated_at=now() WHERE id=$1 AND status='processing' AND attempt_count=$2",
        [delivery.id, attempt, messageId],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return { processed: 1, status: "sent" };
  } catch {
    // Never persist raw SMTP/provider exceptions: they may contain credentials/addresses.
    await pool.query(
      "INSERT INTO notification_delivery_attempts (delivery_id,attempt_number,status,error_code,finished_at) VALUES ($1,$2,'failed','delivery_failed',now()) ON CONFLICT DO NOTHING",
      [delivery.id, attempt],
    );
    await pool.query(
      `UPDATE notification_deliveries SET status=CASE WHEN attempt_count>=coalesce((metadata->>'retryBase')::int,0)+5 THEN 'failed'::delivery_status ELSE 'pending'::delivery_status END,
      last_error='delivery_failed',scheduled_at=now()+make_interval(secs=>least(3600,30*power(2,attempt_count)::int)),updated_at=now()
      WHERE id=$1 AND status='processing' AND attempt_count=$2`,
      [delivery.id, attempt],
    );
    return { processed: 1, status: "retry_or_failed" };
  }
}
