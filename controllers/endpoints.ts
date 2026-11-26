import type { ApiContext } from "@/types/auth";
import { getQueryValues, readRequestBody } from "@/utils/request";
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
export async function actVerifyEmailEndpoint(context: ApiContext) {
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
export async function actListEndpoints(context: ApiContext) {
  return context.json(await listEndpointsServices(context.get("auth")!), {
    headers: { "content-type": "application/json; charset=UTF-8" },
  });
}
export async function actRegisterEndpoint(context: ApiContext) {
  const input = registerEndpointSchema.parse(await readRequestBody(context.req));
  return context.json(
    await registerEndpointServices(input, context.get("auth")!),
    {
      status: 201,
      headers: { "content-type": "application/json; charset=UTF-8" },
    },
  );
}
export async function actDeleteEndpoint(context: ApiContext) {
  const { id } = endpointIdQuerySchema.parse(getQueryValues(context.req.raw));
  await deleteEndpointServices(id, context.get("auth")!);
  return new Response(null, { status: 204 });
}
