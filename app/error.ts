import { createServiceRouteFallback } from "@gorth-com/principle/modules/http/service-errors";

const fallback = createServiceRouteFallback("not_found");
export const routeNotFound = fallback.routeNotFound;
export default fallback.handler;
