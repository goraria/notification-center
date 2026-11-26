import { z } from "zod";

import {
  metadataSchema,
  optionalBooleanQuerySchema,
  paginationSchema,
  uuidSchema,
} from "@/schemas/common";

export const notificationPriorities = [
  "low",
  "normal",
  "high",
  "urgent",
] as const;

export const listNotificationsSchema = paginationSchema.extend({
  unread: optionalBooleanQuerySchema,
  archived: optionalBooleanQuerySchema,
  type: z.string().trim().min(1).max(128).optional(),
});

export const notificationIdQuerySchema = z.object({ id: uuidSchema });
export const optionalNotificationIdQuerySchema = z.object({
  id: uuidSchema.optional(),
});

export const createNotificationSchema = z.object({
  type: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(500),
  body: z.string().trim().max(10_000).nullable().optional(),
  actionUrl: z.string().trim().max(2048).nullable().optional(),
  priority: z.enum(notificationPriorities).default("normal"),
  actorExternalUserId: z.string().trim().min(1).max(512).nullable().optional(),
  resourceType: z.string().trim().min(1).max(64).nullable().optional(),
  resourceId: z.string().trim().min(1).max(512).nullable().optional(),
  payload: metadataSchema.optional(),
  deduplicationKey: z.string().trim().min(1).max(512).nullable().optional(),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export type ListNotificationsInput = z.infer<typeof listNotificationsSchema>;
export type CreateNotificationInput = z.infer<typeof createNotificationSchema>;
