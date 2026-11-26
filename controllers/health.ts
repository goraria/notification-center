import type { ApiContext } from "@/types/auth";

export function actHealth(context: ApiContext) {
  return context.json(
    {
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      service: "notification-center",
    },
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}

export function actStatus(context: ApiContext) {
  return context.json(
    {
      service: "notification-center",
      status: "ok",
    },
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}
