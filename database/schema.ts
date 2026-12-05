export { rateLimit } from "@/database/rate-limit";
import { sql } from "drizzle-orm";
import { relations } from "drizzle-orm/_relations";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const notificationPriority = pgEnum("notification_priority", [
  "low",
  "normal",
  "high",
  "urgent",
]);

export const deliveryChannel = pgEnum("delivery_channel", [
  "in_app",
  "email",
  "push",
  "web_push",
  "sms",
  "webhook",
]);

export const deliveryStatus = pgEnum("delivery_status", [
  "pending",
  "processing",
  "sent",
  "delivered",
  "failed",
  "cancelled",
]);

export const templateStatus = pgEnum("template_status", [
  "draft",
  "active",
  "archived",
]);

export const notificationBatchStatus = pgEnum("notification_batch_status", [
  "pending",
  "processing",
  "completed",
  "failed",
  "cancelled",
]);

export const usersTable = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    externalUserId: text("external_user_id").notNull().unique(),
    name: text("name").notNull().default(""),
    username: varchar("username", { length: 32 }).unique(),
    role: varchar("role", { length: 32 }).notNull().default("user"),
    email: varchar("email", { length: 255 }).notNull().unique(),
    image: text("image"),
    metadata: jsonb("metadata").notNull().default(sql.raw("'{}'::jsonb")),
    lastSeenAt: timestamp("last_seen_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [index("users_last_seen_at_idx").on(table.lastSeenAt)],
);

export const notificationEndpointsTable = pgTable(
  "notification_endpoints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    channel: deliveryChannel("channel").notNull(),
    address: text("address").notNull(),
    provider: varchar("provider", { length: 64 }),
    isVerified: boolean("is_verified").notNull().default(false),
    verifiedAt: timestamp("verified_at", { mode: "date" }),
    isEnabled: boolean("is_enabled").notNull().default(true),
    metadata: jsonb("metadata").notNull().default(sql.raw("'{}'::jsonb")),
    lastUsedAt: timestamp("last_used_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_endpoints_channel_address_key").on(
      table.channel,
      table.address,
    ),
    index("notification_endpoints_user_channel_enabled_idx").on(
      table.userId,
      table.channel,
      table.isEnabled,
    ),
  ],
);

export const notificationPreferencesTable = pgTable(
  "notification_preferences",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    application: varchar("application", { length: 64 }).notNull(),
    notificationType: varchar("notification_type", { length: 128 }).notNull(),
    channel: deliveryChannel("channel").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    mutedUntil: timestamp("muted_until", { mode: "date" }),
    metadata: jsonb("metadata").notNull().default(sql.raw("'{}'::jsonb")),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.userId,
        table.application,
        table.notificationType,
        table.channel,
      ],
    }),
  ],
);

export const notificationTemplatesTable = pgTable(
  "notification_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    application: varchar("application", { length: 64 }).notNull(),
    key: varchar("key", { length: 128 }).notNull(),
    channel: deliveryChannel("channel").notNull(),
    description: text("description"),
    variableSchema: jsonb("variable_schema")
      .notNull()
      .default(sql.raw("'{}'::jsonb")),
    status: templateStatus("status").notNull().default("draft"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_templates_app_key_channel_version_key").on(
      table.application,
      table.key,
      table.channel,
      table.version,
    ),
  ],
);

export const notificationTemplateLocalizationsTable = pgTable(
  "notification_template_localizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templateId: uuid("template_id")
      .notNull()
      .references(() => notificationTemplatesTable.id, { onDelete: "cascade" }),
    locale: varchar("locale", { length: 16 }).notNull(),
    subject: text("subject"),
    title: text("title").notNull(),
    body: text("body"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_template_localizations_template_locale_key").on(
      table.templateId,
      table.locale,
    ),
  ],
);

export const notificationUnsubscriptionsTable = pgTable(
  "notification_unsubscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    application: varchar("application", { length: 64 }).notNull(),
    notificationType: varchar("notification_type", { length: 128 }),
    channel: deliveryChannel("channel"),
    tokenHash: text("token_hash").notNull(),
    reason: text("reason"),
    expiresAt: timestamp("expires_at", { mode: "date" }),
    revokedAt: timestamp("revoked_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_unsubscriptions_token_hash_key").on(
      table.tokenHash,
    ),
    index("notification_unsubscriptions_user_app_idx").on(
      table.userId,
      table.application,
    ),
  ],
);

export const notificationBatchesTable = pgTable(
  "notification_batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    application: varchar("application", { length: 64 }).notNull(),
    key: text("key").notNull(),
    status: notificationBatchStatus("status").notNull().default("pending"),
    notificationCount: integer("notification_count").notNull().default(0),
    scheduledAt: timestamp("scheduled_at", { mode: "date" }).notNull(),
    processedAt: timestamp("processed_at", { mode: "date" }),
    metadata: jsonb("metadata").notNull().default(sql.raw("'{}'::jsonb")),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_batches_application_key_key").on(
      table.application,
      table.key,
    ),
    index("notification_batches_status_scheduled_at_idx").on(
      table.status,
      table.scheduledAt,
    ),
  ],
);

export const notificationsTable = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    recipientUserId: uuid("recipient_user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    application: varchar("application", { length: 64 }).notNull(),
    notificationType: varchar("notification_type", { length: 128 }).notNull(),
    actorExternalUserId: text("actor_external_user_id"),
    resourceType: varchar("resource_type", { length: 64 }),
    resourceId: text("resource_id"),
    title: text("title").notNull(),
    body: text("body"),
    actionUrl: text("action_url"),
    priority: notificationPriority("priority").notNull().default("normal"),
    payload: jsonb("payload").notNull().default(sql.raw("'{}'::jsonb")),
    deduplicationKey: text("deduplication_key"),
    readAt: timestamp("read_at", { mode: "date" }),
    archivedAt: timestamp("archived_at", { mode: "date" }),
    expiresAt: timestamp("expires_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notifications_recipient_application_deduplication_key").on(
      table.recipientUserId,
      table.application,
      table.deduplicationKey,
    ),
    index("notifications_recipient_read_created_at_idx").on(
      table.recipientUserId,
      table.readAt,
      table.createdAt,
    ),
    index("notifications_application_type_created_at_idx").on(
      table.application,
      table.notificationType,
      table.createdAt,
    ),
    index("notifications_resource_idx").on(
      table.application,
      table.resourceType,
      table.resourceId,
    ),
  ],
);

export const notificationDeliveriesTable = pgTable(
  "notification_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notificationsTable.id, { onDelete: "cascade" }),
    endpointId: uuid("endpoint_id").references(
      () => notificationEndpointsTable.id,
      { onDelete: "set null" },
    ),
    batchId: uuid("batch_id").references(() => notificationBatchesTable.id, {
      onDelete: "set null",
    }),
    channel: deliveryChannel("channel").notNull(),
    provider: varchar("provider", { length: 64 }),
    providerMessageId: text("provider_message_id"),
    status: deliveryStatus("status").notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(0),
    scheduledAt: timestamp("scheduled_at", { mode: "date" })
      .notNull()
      .defaultNow(),
    sentAt: timestamp("sent_at", { mode: "date" }),
    deliveredAt: timestamp("delivered_at", { mode: "date" }),
    failedAt: timestamp("failed_at", { mode: "date" }),
    lastError: text("last_error"),
    metadata: jsonb("metadata").notNull().default(sql.raw("'{}'::jsonb")),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_deliveries_provider_message_key").on(
      table.provider,
      table.providerMessageId,
    ),
    index("notification_deliveries_notification_id_idx").on(
      table.notificationId,
    ),
    index("notification_deliveries_status_scheduled_at_idx").on(
      table.status,
      table.scheduledAt,
    ),
    index("notification_deliveries_endpoint_id_idx").on(table.endpointId),
  ],
);

export const notificationDeliveryAttemptsTable = pgTable(
  "notification_delivery_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deliveryId: uuid("delivery_id")
      .notNull()
      .references(() => notificationDeliveriesTable.id, {
        onDelete: "cascade",
      }),
    attemptNumber: integer("attempt_number").notNull(),
    status: deliveryStatus("status").notNull(),
    providerReference: text("provider_reference"),
    errorCode: varchar("error_code", { length: 128 }),
    errorMessage: text("error_message"),
    response: jsonb("response").notNull().default(sql.raw("'{}'::jsonb")),
    startedAt: timestamp("started_at", { mode: "date" }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { mode: "date" }),
  },
  (table) => [
    uniqueIndex("notification_delivery_attempts_delivery_number_key").on(
      table.deliveryId,
      table.attemptNumber,
    ),
  ],
);

export const usersRelations = relations(usersTable, ({ many }) => ({
  endpoints: many(notificationEndpointsTable),
  preferences: many(notificationPreferencesTable),
  notifications: many(notificationsTable),
}));

export const notificationsRelations = relations(
  notificationsTable,
  ({ many, one }) => ({
    recipient: one(usersTable, {
      fields: [notificationsTable.recipientUserId],
      references: [usersTable.id],
    }),
    deliveries: many(notificationDeliveriesTable),
  }),
);

export const notificationDeliveriesRelations = relations(
  notificationDeliveriesTable,
  ({ one }) => ({
    notification: one(notificationsTable, {
      fields: [notificationDeliveriesTable.notificationId],
      references: [notificationsTable.id],
    }),
    endpoint: one(notificationEndpointsTable, {
      fields: [notificationDeliveriesTable.endpointId],
      references: [notificationEndpointsTable.id],
    }),
  }),
);

export type User = typeof usersTable.$inferSelect;
export type Notification = typeof notificationsTable.$inferSelect;
export type NotificationPreference =
  typeof notificationPreferencesTable.$inferSelect;
export type NotificationEndpoint =
  typeof notificationEndpointsTable.$inferSelect;
export type NotificationDelivery =
  typeof notificationDeliveriesTable.$inferSelect;
export type NotificationTemplate =
  typeof notificationTemplatesTable.$inferSelect;
export type NotificationTemplateLocalization =
  typeof notificationTemplateLocalizationsTable.$inferSelect;
export type NotificationUnsubscription =
  typeof notificationUnsubscriptionsTable.$inferSelect;
export type NotificationBatch = typeof notificationBatchesTable.$inferSelect;
export type NotificationDeliveryAttempt =
  typeof notificationDeliveryAttemptsTable.$inferSelect;
export { platformApplication } from "@/database/platform-application";
