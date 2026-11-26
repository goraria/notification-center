import { z } from "zod";
import { createNotificationSchema } from "@/schemas/notifications";

export const publishEventSchema = createNotificationSchema.extend({
  recipientExternalUserId: z.string().trim().min(1).max(255),
  // Optional provisioning data from an allowlisted backend publisher. This
  // creates only a notification profile, never an SSO account or a login grant.
  recipientProfile: z
    .object({ name: z.string().trim().max(255), email: z.email().max(255) })
    .optional(),
  deduplicationKey: z.string().trim().min(1).max(255),
  channels: z
    .array(z.enum(["email", "push", "web_push"]))
    .max(3)
    .default([]),
});
export type PublishEventInput = z.infer<typeof publishEventSchema>;
