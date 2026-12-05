import type { Event } from "@/modules/utils/interface";
import { getQueryValues } from "@gorth-com/principle/modules/http/request";
import { readRequestBody } from "@/utils/request";
import {
  createNotificationSchema,
  listNotificationsSchema,
  notificationIdQuerySchema,
  optionalNotificationIdQuerySchema,
} from "@/schemas/notifications";
import {
  rawArchiveNotification as archiveNotificationServices,
  rawCountUnreadNotifications as countUnreadNotificationsServices,
  rawCreateNotification as createNotificationServices,
  rawDeleteNotification as deleteNotificationServices,
  rawListNotifications as listNotificationsServices,
  rawMarkNotificationsRead as markNotificationsReadServices,
} from "@/models/notifications";

export async function actListNotifications(context: Event) {
  const input = listNotificationsSchema.parse(getQueryValues(context.req.raw));
  return context.json(
    await listNotificationsServices(input, context.get("auth")!),
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}
export async function actCountUnreadNotifications(context: Event) {
  return context.json(
    await countUnreadNotificationsServices(context.get("auth")!),
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}
export async function actCreateNotification(context: Event) {
  const input = createNotificationSchema.parse(await readRequestBody(context.req));
  return context.json(
    await createNotificationServices(input, context.get("auth")!),
    {
      status: 201,
      headers: { "content-type": "application/json; charset=UTF-8" },
    },
  );
}
export async function actMarkNotificationsRead(context: Event) {
  const { id } = optionalNotificationIdQuerySchema.parse(
    getQueryValues(context.req.raw),
  );
  return context.json(
    await markNotificationsReadServices(id, context.get("auth")!),
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}
export async function actArchiveNotification(context: Event) {
  const { id } = notificationIdQuerySchema.parse(getQueryValues(context.req.raw));
  return context.json(
    await archiveNotificationServices(id, context.get("auth")!),
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}
export async function actDeleteNotification(context: Event) {
  const { id } = notificationIdQuerySchema.parse(getQueryValues(context.req.raw));
  await deleteNotificationServices(id, context.get("auth")!);
  return new Response(null, { status: 204 });
}
