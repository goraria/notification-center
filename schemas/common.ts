import { z } from "zod";

export const uuidSchema = z.string().uuid();
export const metadataSchema = z.record(z.string(), z.unknown());
export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const optionalBooleanQuerySchema = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();
