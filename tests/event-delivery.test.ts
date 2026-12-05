import { Hono } from "hono"
import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  verify: vi.fn(),
  query: vi.fn(),
  release: vi.fn(),
  send: vi.fn(),
}));
vi.mock("@/lib/auth/platform-application", () => ({
  getPlatformClient: async (clientId: string) => {
    if (clientId === "commerce-machine") {
      return { application: null, machineEnabled: true, userEnabled: false };
    }
    if (clientId === "notify-video-server") {
      return { application: "video", machineEnabled: true, userEnabled: true };
    }
    return undefined;
  },
  getPlatformServiceOrigin: async () => "https://notify.example",
}));
vi.mock("@/utils/environment", () => ({
  oauthClientBindings: undefined,
  authUrl: "https://sso.example",
  serviceUrl: "https://notify.example",
  nodeEnv: "production",
}));
vi.mock("better-auth/oauth2", async (original) => ({
  ...(await original<typeof import("better-auth/oauth2")>()),
  verifyAccessTokenRequest: state.verify,
}));
vi.mock("@/database", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const database = drizzle.mock();
  database._.session.prepareQuery = (query) => ({
    execute: async () => (await state.query(query.sql, query.params)).rows,
  }) as ReturnType<typeof database._.session.prepareQuery>;
  database.transaction = async (run) => {
    await state.query("BEGIN");
    try {
      const value = await run(database as never);
      await state.query("COMMIT");
      return value;
    } catch (error) {
      await state.query("ROLLBACK");
      throw error;
    }
  };
  return {
    database,
  pool: {
    query: state.query,
    connect: async () => ({ query: state.query, release: state.release }),
  },
  };
});
vi.mock("@/lib/delivery", () => ({ sendDelivery: state.send }));
import { requireEventPublisher } from "@/middlewares/event";
import { rawPublishEvent } from "@/services/events";
import { rawDeliverNextNotification } from "@/models/notification-deliveries";
import { publishEventSchema } from "@/schemas/events";

const claims = () => ({
  sub: "notify-video-server",
  azp: "notify-video-server",
  scope: "video:notification:publish",
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 600,
});
function app() {
  return new Hono().post(
    "/event",
    requireEventPublisher(),
    (c) =>
      Response.json(
        { application: c.get("eventApplication")! },
        { headers: { "content-type": "application/json; charset=UTF-8" } },
      ),
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  state.query.mockReset().mockResolvedValue({ rows: [] });
  state.verify.mockResolvedValue(claims());
});
it("permits only the registered confidential client and binds its application", async () => {
  const result = await app().request("/event", {
    method: "POST",
    headers: { Authorization: "Bearer credential" },
  });
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ application: "video" });
  expect(state.verify.mock.calls[0]![1].verifyOptions).toMatchObject({
    issuer: "https://sso.example/auth",
    audience: "https://notify.example",
    typ: "at+jwt",
  });
});
it.each([
  { ...claims(), azp: "gorth-video-streaming-platform" },
  { ...claims(), sub: "user-subject", sid: "user-session" },
  {
    ...claims(),
    scope: "chat:notification:publish video:notification:publish",
  },
  { ...claims(), azp: "toString" },
])(
  "rejects public/user/wrong-app grants before touching delivery data",
  async (value) => {
    state.verify.mockResolvedValue(value);
    expect(
      (
        await app().request("/event", {
          method: "POST",
          headers: { Authorization: "Bearer credential" },
        })
      ).status,
    ).toBe(403);
    expect(state.query).not.toHaveBeenCalled();
  },
);
it("rejects a missing bearer without calling verification", async () => {
  expect((await app().request("/event", { method: "POST" })).status).toBe(401);
  expect(state.verify).not.toHaveBeenCalled();
});
it("deduplicates an event without enqueuing delivery again", async () => {
  state.query
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ id: "recipient" }] })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ id: "existing" }] })
    .mockResolvedValueOnce({ rows: [] });
  expect(
    await rawPublishEvent(
      publishEventSchema.parse({
        recipientExternalUserId: "subject",
        type: "reply",
        title: "Reply",
        deduplicationKey: "event-1",
        channels: ["email"],
      }),
      "video",
    ),
  ).toEqual({ id: "existing", reused: true });
  expect(
    state.query.mock.calls.some(([query]) =>
      query.includes("INSERT INTO notification_deliveries"),
    ),
  ).toBe(false);
  expect(state.release).toHaveBeenCalledOnce();
});
it("does not send a revoked, expired, disabled or missing endpoint", async () => {
  state.query
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({
      rows: [
        {
          id: "delivery",
          notificationId: "notification",
          endpointId: "endpoint",
          channel: "email",
          attemptCount: 1,
        },
      ],
    })
    .mockResolvedValueOnce({ rows: [] });
  expect(await rawDeliverNextNotification()).toMatchObject({
    status: "cancelled",
  });
  expect(state.send).not.toHaveBeenCalled();
  expect(state.query.mock.calls[2]![0]).toContain(
    "notification_unsubscriptions",
  );
});
it("records sanitized failure and schedules retry without retaining provider secrets", async () => {
  state.query
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({
      rows: [
        {
          id: "delivery",
          notificationId: "notification",
          endpointId: "endpoint",
          channel: "email",
          attemptCount: 2,
        },
      ],
    })
    .mockResolvedValueOnce({
      rows: [
        {
          isEnabled: true,
          isVerified: true,
          address: "user@example.test",
          title: "Hello",
        },
      ],
    });
  state.send.mockRejectedValue(new Error("SMTP secret=password"));
  expect(await rawDeliverNextNotification()).toMatchObject({
    status: "retry_or_failed",
  });
  expect(JSON.stringify(state.query.mock.calls)).not.toContain("password");
  expect(state.query.mock.calls.at(-1)![0]).toMatch(/"attempt_count" = \$\d+/);
  expect(state.query.mock.calls.at(-1)![1]).toContain(2);
});

it("keeps in-app mute policy separate from external channel delivery", async () => {
  state.query.mockImplementation(async (query: string) =>
    query.startsWith("SELECT id FROM users")
      ? { rows: [{ id: "recipient" }] }
      : query.includes("INSERT INTO notifications")
        ? { rows: [{ id: "notification" }] }
        : { rows: [] },
  );
  expect(
    await rawPublishEvent(
      publishEventSchema.parse({
        recipientExternalUserId: "subject",
        type: "issue.updated",
        title: "Changed",
        deduplicationKey: "task-event",
        channels: ["email"],
      }),
      "task",
    ),
  ).toEqual({ id: "notification", reused: false });
  const insert = state.query.mock.calls.find(([query]) =>
    query.includes("INSERT INTO notifications"),
  )!;
  expect(insert[0]).toContain("archived_at");
  expect(insert[0]).toContain("p.channel='in_app'");
  expect(insert[0]).toContain("u.revoked_at IS NULL");
  expect(insert[1].slice(0, 3)).toEqual(["recipient", "task", "issue.updated"]);
  const delivery = state.query.mock.calls.find(([query]) =>
    query.includes("INSERT INTO notification_deliveries"),
  )!;
  expect(delivery[1]).toEqual([
    "notification",
    "recipient",
    ["email"],
    "task",
    "issue.updated",
  ]);
});
it("rolls back unknown recipients without creating any notification", async () => {
  await expect(
    rawPublishEvent(
      publishEventSchema.parse({
        recipientExternalUserId: "missing",
        type: "issue.updated",
        title: "Changed",
        deduplicationKey: "task-event",
      }),
      "task",
    ),
  ).rejects.toMatchObject({ message: "recipient_not_registered" });
  expect(
    state.query.mock.calls.some(([query]) =>
      query.includes("INSERT INTO notifications"),
    ),
  ).toBe(false);
  expect(state.query.mock.calls.at(-1)?.[0]).toBe("ROLLBACK");
  expect(state.release).toHaveBeenCalledOnce();
});

it("allows a trusted event publisher to provision only the recipient notification profile", async () => {
  state.query.mockImplementation(async (query: string) =>
    query.startsWith("SELECT id FROM users")
      ? { rows: [{ id: "new-recipient" }] }
      : query.includes("INSERT INTO notifications")
        ? { rows: [{ id: "notification" }] }
        : { rows: [] },
  );
  await rawPublishEvent(
    publishEventSchema.parse({
      recipientExternalUserId: "sso-recipient",
      recipientProfile: { name: "Recipient", email: "recipient@example.test" },
      type: "issue.created",
      title: "Assigned",
      deduplicationKey: "task-create",
    }),
    "task",
  );
  const provision = state.query.mock.calls.find(([query]) =>
    query.includes("INSERT INTO users"),
  )!;
  expect(provision[1]).toEqual([
    "sso-recipient",
    "Recipient",
    "recipient@example.test",
  ]);
  expect(provision[0]).toContain("ON CONFLICT(external_user_id) DO NOTHING");
  expect(provision[0]).not.toMatch(/UPDATE|session|password/i);
});

it("uses the signed application scope for machine-only integrations", async () => {
  state.verify.mockResolvedValue({
    ...claims(),
    sub: "commerce-machine",
    azp: "commerce-machine",
    scope: "marketplace:notification:publish",
  });
  const result = await app().request("/event", {
    method: "POST",
    headers: { Authorization: "Bearer machine" },
  });
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ application: "marketplace" });
});
