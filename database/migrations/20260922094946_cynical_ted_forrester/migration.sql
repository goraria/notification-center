CREATE TYPE "delivery_channel" AS ENUM('in_app', 'email', 'push', 'web_push', 'sms', 'webhook');--> statement-breakpoint
CREATE TYPE "delivery_status" AS ENUM('pending', 'processing', 'sent', 'delivered', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "notification_batch_status" AS ENUM('pending', 'processing', 'completed', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "notification_priority" AS ENUM('low', 'normal', 'high', 'urgent');--> statement-breakpoint
CREATE TYPE "template_status" AS ENUM('draft', 'active', 'archived');--> statement-breakpoint
CREATE TABLE "notification_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"application" varchar(64) NOT NULL,
	"key" text NOT NULL,
	"status" "notification_batch_status" DEFAULT 'pending'::"notification_batch_status" NOT NULL,
	"notification_count" integer DEFAULT 0 NOT NULL,
	"scheduled_at" timestamp NOT NULL,
	"processed_at" timestamp,
	"metadata" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"notification_id" uuid NOT NULL,
	"endpoint_id" uuid,
	"batch_id" uuid,
	"channel" "delivery_channel" NOT NULL,
	"provider" varchar(64),
	"provider_message_id" text,
	"status" "delivery_status" DEFAULT 'pending'::"delivery_status" NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"scheduled_at" timestamp DEFAULT now() NOT NULL,
	"sent_at" timestamp,
	"delivered_at" timestamp,
	"failed_at" timestamp,
	"last_error" text,
	"metadata" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_delivery_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"delivery_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" "delivery_status" NOT NULL,
	"provider_reference" text,
	"error_code" varchar(128),
	"error_message" text,
	"response" jsonb DEFAULT '{}' NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "notification_endpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"channel" "delivery_channel" NOT NULL,
	"address" text NOT NULL,
	"provider" varchar(64),
	"is_verified" boolean DEFAULT false NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"metadata" jsonb DEFAULT '{}' NOT NULL,
	"last_used_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"user_id" uuid,
	"application" varchar(64),
	"notification_type" varchar(128),
	"channel" "delivery_channel",
	"enabled" boolean DEFAULT true NOT NULL,
	"muted_until" timestamp,
	"metadata" jsonb DEFAULT '{}' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "notification_preferences_pkey" PRIMARY KEY("user_id","application","notification_type","channel")
);
--> statement-breakpoint
CREATE TABLE "notification_template_localizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"template_id" uuid NOT NULL,
	"locale" varchar(16) NOT NULL,
	"subject" text,
	"title" text NOT NULL,
	"body" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"application" varchar(64) NOT NULL,
	"key" varchar(128) NOT NULL,
	"channel" "delivery_channel" NOT NULL,
	"description" text,
	"variable_schema" jsonb DEFAULT '{}' NOT NULL,
	"status" "template_status" DEFAULT 'draft'::"template_status" NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_unsubscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"application" varchar(64) NOT NULL,
	"notification_type" varchar(128),
	"channel" "delivery_channel",
	"token_hash" text NOT NULL,
	"reason" text,
	"expires_at" timestamp,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"recipient_user_id" uuid NOT NULL,
	"application" varchar(64) NOT NULL,
	"notification_type" varchar(128) NOT NULL,
	"actor_external_user_id" text,
	"resource_type" varchar(64),
	"resource_id" text,
	"title" text NOT NULL,
	"body" text,
	"action_url" text,
	"priority" "notification_priority" DEFAULT 'normal'::"notification_priority" NOT NULL,
	"payload" jsonb DEFAULT '{}' NOT NULL,
	"deduplication_key" text,
	"read_at" timestamp,
	"archived_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"external_user_id" text NOT NULL UNIQUE,
	"name" text DEFAULT '' NOT NULL,
	"username" varchar(32) UNIQUE,
	"role" varchar(32) DEFAULT 'user' NOT NULL,
	"email" varchar(255) NOT NULL UNIQUE,
	"image" text,
	"metadata" jsonb DEFAULT '{}' NOT NULL,
	"last_seen_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "notification_batches_application_key_key" ON "notification_batches" ("application","key");--> statement-breakpoint
CREATE INDEX "notification_batches_status_scheduled_at_idx" ON "notification_batches" ("status","scheduled_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_deliveries_provider_message_key" ON "notification_deliveries" ("provider","provider_message_id");--> statement-breakpoint
CREATE INDEX "notification_deliveries_notification_id_idx" ON "notification_deliveries" ("notification_id");--> statement-breakpoint
CREATE INDEX "notification_deliveries_status_scheduled_at_idx" ON "notification_deliveries" ("status","scheduled_at");--> statement-breakpoint
CREATE INDEX "notification_deliveries_endpoint_id_idx" ON "notification_deliveries" ("endpoint_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_delivery_attempts_delivery_number_key" ON "notification_delivery_attempts" ("delivery_id","attempt_number");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_endpoints_channel_address_key" ON "notification_endpoints" ("channel","address");--> statement-breakpoint
CREATE INDEX "notification_endpoints_user_channel_enabled_idx" ON "notification_endpoints" ("user_id","channel","is_enabled");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_template_localizations_template_locale_key" ON "notification_template_localizations" ("template_id","locale");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_templates_app_key_channel_version_key" ON "notification_templates" ("application","key","channel","version");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_unsubscriptions_token_hash_key" ON "notification_unsubscriptions" ("token_hash");--> statement-breakpoint
CREATE INDEX "notification_unsubscriptions_user_app_idx" ON "notification_unsubscriptions" ("user_id","application");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_recipient_application_deduplication_key" ON "notifications" ("recipient_user_id","application","deduplication_key");--> statement-breakpoint
CREATE INDEX "notifications_recipient_read_created_at_idx" ON "notifications" ("recipient_user_id","read_at","created_at");--> statement-breakpoint
CREATE INDEX "notifications_application_type_created_at_idx" ON "notifications" ("application","notification_type","created_at");--> statement-breakpoint
CREATE INDEX "notifications_resource_idx" ON "notifications" ("application","resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "users_last_seen_at_idx" ON "users" ("last_seen_at");--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_notification_id_notifications_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_Ea5oROrPvQTT_fkey" FOREIGN KEY ("endpoint_id") REFERENCES "notification_endpoints"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_batch_id_notification_batches_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "notification_batches"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notification_delivery_attempts" ADD CONSTRAINT "notification_delivery_attempts_dSeE9fldzCSl_fkey" FOREIGN KEY ("delivery_id") REFERENCES "notification_deliveries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_endpoints" ADD CONSTRAINT "notification_endpoints_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_template_localizations" ADD CONSTRAINT "notification_template_localizations_86OYuieaVyA6_fkey" FOREIGN KEY ("template_id") REFERENCES "notification_templates"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_unsubscriptions" ADD CONSTRAINT "notification_unsubscriptions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_users_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE;