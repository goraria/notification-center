import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  rows: [] as unknown[],
  values: {} as Record<string, unknown>,
}));
vi.mock("@/database", () => ({
  database: {
    select: () => ({
      from: () => ({ where: () => ({ limit: async () => state.rows }) }),
    }),
    insert: () => ({
      values(value: Record<string, unknown>) {
        state.values = value;
        return { returning: async () => [{ id: "endpoint", ...value }] };
      },
    }),
    update: () => ({
      set(value: Record<string, unknown>) {
        state.values = value;
        return {
          where: () => ({
            returning: async () => [{ id: "endpoint", ...value }],
          }),
        };
      },
    }),
  },
}));
vi.mock("@/utils/environment", () => ({ oauthClientBindings: undefined, authUrl: "https://sso.example" }));
import { rawRegisterEndpoint } from "@/models/notification-endpoints";
import { rawVerifyEmailEndpoint } from "@/models/notification-endpoints";
import { registerEndpointSchema } from "@/schemas/endpoints";
const auth = {
  user: { id: "user", externalUserId: "subject", email: "user@example.test" },
} as never;
beforeEach(() => {
  state.rows = [];
  state.values = {};
  vi.spyOn(globalThis, "fetch").mockRejectedValue(
    new Error("unexpected network call"),
  );
});
it("never accepts a self-asserted verified flag from the browser", async () => {
  await rawRegisterEndpoint(
    registerEndpointSchema.parse({
      channel: "email",
      address: "USER@example.test",
      isVerified: true,
    }),
    auth,
  );
  expect(state.values.isVerified).toBe(false);
  expect(state.values.address).toBe("user@example.test");
});
it("does not let another account squat a recipient's email endpoint", async () => {
  await expect(
    rawRegisterEndpoint(
      registerEndpointSchema.parse({
        channel: "email",
        address: "victim@example.test",
      }),
      auth,
    ),
  ).rejects.toThrow("email_endpoint_must_match_account");
});
it("does not inherit a legacy browser-controlled verification flag", async () => {
  state.rows = [
    {
      id: "endpoint",
      userId: "user",
      channel: "email",
      address: "user@example.test",
      isVerified: true,
      verifiedAt: null,
    },
  ];
  await rawRegisterEndpoint(
    registerEndpointSchema.parse({
      channel: "email",
      address: "user@example.test",
      isVerified: true,
    }),
    auth,
  );
  expect(state.values.isVerified).toBe(false);
});
it("requires matching subject and an email explicitly verified by SSO", async () => {
  state.rows = [
    {
      id: "endpoint",
      userId: "user",
      channel: "email",
      address: "user@example.test",
    },
  ];
  vi.mocked(fetch).mockResolvedValue(
    Response.json({
      sub: "subject",
      email: "user@example.test",
      email_verified: false,
    }),
  );
  await expect(
    rawVerifyEmailEndpoint("endpoint", "Bearer credential", auth),
  ).rejects.toThrow("email_not_verified_by_sso");
  vi.mocked(fetch).mockResolvedValue(
    Response.json({
      sub: "subject",
      email: "user@example.test",
      email_verified: true,
    }),
  );
  expect(
    await rawVerifyEmailEndpoint("endpoint", "Bearer credential", auth),
  ).toMatchObject({ isVerified: true, verifiedAt: expect.any(Date) });
  expect(vi.mocked(fetch).mock.calls.at(-1)![1]!.redirect).toBe("error");
});
