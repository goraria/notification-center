import type { Binding, Event } from "@/modules/utils/interface";
import type { MiddlewareHandler } from "hono";
import { serviceAuthFailure, serviceTokenConfiguration } from "@/lib/auth/verification";
import { verifyServiceMachineGrant } from "@/modules/structure/platform-machine-verification";

export function requireEventPublisher(): MiddlewareHandler<Binding> {
  return async (context: Event, next) => {
    try {
      const grant = await verifyServiceMachineGrant(
        context.req.raw,
        await serviceTokenConfiguration(),
        { suffix: "notification:publish" },
      );
      context.set("eventApplication", grant.application!);
    } catch (error) {
      return serviceAuthFailure(error, context.req.raw);
    }
    return await next();
  };
}
