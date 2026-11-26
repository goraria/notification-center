import { z } from "zod";

import { metadataSchema } from "@/schemas/common";

export const deliveryChannels = [
  "in_app",
  "email",
  "push",
  "web_push",
  "sms",
  "webhook",
] as const;

export const preferenceKeySchema = z.object({
  type: z.string().trim().min(1).max(128),
  channel: z.enum(deliveryChannels),
});

export const upsertPreferenceSchema = preferenceKeySchema.extend({
  enabled: z.boolean().default(true),
  mutedUntil: z.string().datetime({ offset: true }).nullable().optional(),
  metadata: metadataSchema.optional(),
});

export type UpsertPreferenceInput = z.infer<typeof upsertPreferenceSchema>;
