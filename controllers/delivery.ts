import type { Event } from "@/utils/interface";
import { getQueryValues } from "@/modules/principle/request";
import { paginationSchema, uuidSchema } from "@/schemas/common";
import {
  rawListDeliveriesManagement as listDeliveriesServices,
  rawRetryDeliveryManagement as retryDeliveryServices,
} from "@/models/notification-deliveries";

export async function actListDeliveries(c: Event) {
  const page = paginationSchema.parse(getQueryValues(c.req.raw));
  return c.json(
    await listDeliveriesServices(page.limit, page.offset, c.get("auth")!),
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}
export async function actRetryDelivery(c: Event) {
  return c.json(
    await retryDeliveryServices(
      uuidSchema.parse(c.req.param("id")!),
      c.get("auth")!,
    ),
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}
