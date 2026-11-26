import { Hono } from "hono";
import { actListDeliveries, actRetryDelivery } from "@/controllers/delivery";
import {
  actDeleteEndpoint,
  actListEndpoints,
  actRegisterEndpoint,
  actVerifyEmailEndpoint,
} from "@/controllers/endpoints";
import { actPublishEvent } from "@/controllers/events";
import {
  actArchiveNotification,
  actCountUnreadNotifications,
  actCreateNotification,
  actDeleteNotification,
  actListNotifications,
  actMarkNotificationsRead,
} from "@/controllers/notifications";
import {
  actDeletePreference,
  actListPreferences,
  actUpsertPreference,
} from "@/controllers/preferences";
import { requireAuth } from "@/middlewares/auth";
import { requireEventPublisher } from "@/middlewares/event";

export const notificationRoutes = new Hono();

notificationRoutes.post("/endpoint/verify", requireAuth("write"), actVerifyEmailEndpoint);
notificationRoutes.post("/delivery/:id/retry", requireAuth("write"), actRetryDelivery);
notificationRoutes.delete("/", requireAuth("write"), actDeleteNotification);
notificationRoutes.get("/", requireAuth("read"), actListNotifications);
notificationRoutes.post("/", requireAuth("write"), actCreateNotification);
notificationRoutes.patch("/archive", requireAuth("write"), actArchiveNotification);
notificationRoutes.get("/count", requireAuth("read"), actCountUnreadNotifications);
notificationRoutes.get("/delivery", requireAuth("read"), actListDeliveries);
notificationRoutes.delete("/endpoint", requireAuth("write"), actDeleteEndpoint);
notificationRoutes.get("/endpoint", requireAuth("read"), actListEndpoints);
notificationRoutes.post("/endpoint", requireAuth("write"), actRegisterEndpoint);
notificationRoutes.post("/event", requireEventPublisher(), actPublishEvent);
notificationRoutes.delete("/preference", requireAuth("write"), actDeletePreference);
notificationRoutes.get("/preference", requireAuth("read"), actListPreferences);
notificationRoutes.put("/preference", requireAuth("write"), actUpsertPreference);
notificationRoutes.patch("/read", requireAuth("write"), actMarkNotificationsRead);
