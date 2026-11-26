import { readRequestBody } from "@/utils/request";
import type { ApiContext } from "@/types/auth";
import { publishEventSchema } from "@/schemas/events";
import { rawPublishEvent as publishEventServices } from "@/services/events";

export async function actPublishEvent(context: ApiContext) {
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
