import type { Binding, Event } from "@/utils/interface";
import type { MiddlewareHandler } from "hono";
import { serviceAuthFailure, serviceTokenConfiguration } from "@/lib/auth/verification";
import { verifyServiceMachineGrant } from "@/modules/structure/machine-verification";
import { applicationNamespaces } from "@/utils/constant";

const scopes = Object.fromEntries(
  applicationNamespaces.map((application) => [`${application}:notification:publish`, application]),
);

export function requireEventPublisher(): MiddlewareHandler<Binding> {
  return async (context: Event, next) => {
    try {
      const grant = await verifyServiceMachineGrant(
        context.req.raw, "notify", await serviceTokenConfiguration(), Object.keys(scopes),
      );
      context.set("eventApplication", scopes[grant.scope]);
    } catch (error) {
      return serviceAuthFailure(error, context.req.raw);
    }
    return await next();
  };
}
