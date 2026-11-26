import { z } from "zod";

import { metadataSchema, uuidSchema } from "@/schemas/common";
import { deliveryChannels } from "@/schemas/preferences";

export const endpointIdQuerySchema = z.object({ id: uuidSchema });

export const registerEndpointSchema = z.object({
  channel: z.enum(deliveryChannels).refine((value) => value !== "in_app", {
    message: "in_app_does_not_require_endpoint",
  }),
  address: z.string().trim().min(1).max(2048),
  provider: z.string().trim().min(1).max(64).nullable().optional(),
  isVerified: z.boolean().default(false),
  isEnabled: z.boolean().default(true),
  metadata: metadataSchema.optional(),
});

export type RegisterEndpointInput = z.infer<typeof registerEndpointSchema>;
