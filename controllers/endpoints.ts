import type { Event } from "@/modules/utils/interface";
import { getQueryValues } from "@gorth-com/principle/modules/http/request";
import { readRequestBody } from "@/utils/request";
import {
  endpointIdQuerySchema,
  registerEndpointSchema,
} from "@/schemas/endpoints";
import {
  rawDeleteEndpoint as deleteEndpointServices,
  rawListEndpoints as listEndpointsServices,
  rawRegisterEndpoint as registerEndpointServices,
} from "@/models/notification-endpoints";

import { rawVerifyEmailEndpoint as verifyEmailEndpointServices } from "@/models/notification-endpoints";
export async function actVerifyEmailEndpoint(context: Event) {
  const { id } = endpointIdQuerySchema.parse(getQueryValues(context.req.raw));
  return context.json(
    await verifyEmailEndpointServices(
      id,
      context.req.header("authorization")!,
      context.get("auth")!,
    ),
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}
export async function actListEndpoints(context: Event) {
  return context.json(await listEndpointsServices(context.get("auth")!), {
    headers: { "content-type": "application/json; charset=UTF-8" },
  });
}
export async function actRegisterEndpoint(context: Event) {
  const input = registerEndpointSchema.parse(await readRequestBody(context.req));
  return context.json(
    await registerEndpointServices(input, context.get("auth")!),
    {
      status: 201,
      headers: { "content-type": "application/json; charset=UTF-8" },
    },
  );
}
export async function actDeleteEndpoint(context: Event) {
  const { id } = endpointIdQuerySchema.parse(getQueryValues(context.req.raw));
  await deleteEndpointServices(id, context.get("auth")!);
  return new Response(null, { status: 204 });
}
