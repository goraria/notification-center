import { readRequestBody } from "@/utils/request";
import type { Event } from "@/modules/utils/interface";
import { publishEventSchema } from "@/schemas/events";
import { rawPublishEvent as publishEventServices } from "@/services/events";

export async function actPublishEvent(context: Event) {
  return context.json(
    await publishEventServices(
      publishEventSchema.parse(await readRequestBody(context.req)),
      context.get("eventApplication")!,
    ),
    {
      status: 202,
      headers: { "content-type": "application/json; charset=UTF-8" },
    },
  );
}
