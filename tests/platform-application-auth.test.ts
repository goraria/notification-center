import { exportJWK, generateKeyPair, SignJWT } from "@gorth-com/principle/cores/jose";
import { Hono } from "hono";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import { rawReorderPlatformApplicationsManagement } from "@/models/platform-application";
import { platformApplicationRoute } from "@/routes/platform-application";

vi.mock("@/utils/environment", () => ({
  authUrl: "https://sso.example",
  isProduction: true,
}));
vi.mock("@/lib/auth/platform-application", () => ({
  getPlatformServiceOrigin: async () => "https://service.example",
}));
vi.mock("@/models/platform-application", () => ({
  rawListPlatformApplicationsManagement: async () => [],
  rawReorderPlatformApplicationsManagement: vi.fn(async () => undefined),
  rawUpdatePlatformApplicationManagement: async () => ({ result: "updated", items: [] }),
}));

const router = new Hono();
const url = "/internal/platform-application";
router.route(url, platformApplicationRoute);

let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let publicKey: Awaited<ReturnType<typeof exportJWK>>;
beforeAll(async () => {
  keys = await generateKeyPair("ES256");
  publicKey = {
    ...(await exportJWK(keys.publicKey)),
    kid: "sso-platform-management",
    alg: "ES256",
  };
});
beforeEach(() => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== "https://sso.example/auth/jwks")
      throw new Error("Unexpected auth request");
    return Response.json({ keys: [publicKey] });
  });
});

function sign(
  claims: Record<string, unknown> = {},
  audience = "https://service.example",
  typ = "at+jwt",
) {
  return new SignJWT({
    sub: "sso-management",
    azp: "sso-management",
    scope: "service:sso:read",
    "urn:gorth:platform-application:management": true,
    ...claims,
  })
    .setProtectedHeader({ alg: "ES256", kid: "sso-platform-management", typ })
    .setIssuer("https://sso.example/auth")
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(keys.privateKey);
}

it("requires an OAuth access token and emits a Bearer challenge", async () => {
  const response = await router.request(url);
  expect(response.status).toBe(401);
  expect(response.headers.get("WWW-Authenticate")).toMatch(/^Bearer/);
  expect((await router.request(url, {
    headers: { Authorization: `Bearer ${await sign({}, undefined, "JWT")}` },
  })).status).toBe(401);
});

it("offers read and write only with the corresponding management scopes", async () => {
  const headers = {
    Authorization: `Bearer ${await sign({ azp: "rotated-sso-client", sub: "rotated-sso-client" })}`,
  };
  const read = await router.request(url, { headers });
  expect(read.status).toBe(200);
  expect(read.headers.get("Cache-Control")).toBe("no-store");
  expect((await router.request(url, { method: "PATCH", headers })).status).toBe(403);
  expect((await router.request(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${await sign({ scope: "service:sso:write" })}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ id: "f609dbe2-833f-4100-a094-a6d282523d57", enabled: false }),
  })).status).toBe(200);
});

it("validates a reorder payload and distinguishes a stale ordering", async () => {
  const headers = {
    Authorization: `Bearer ${await sign({ scope: "service:sso:write" })}`,
    "Content-Type": "application/json",
  };
  const first = "f609dbe2-833f-4100-a094-a6d282523d57";
  const second = "f609dbe2-833f-4100-a094-a6d282523d58";
  const before = [first, second];
  const invalid = await router.request(url, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ before, after: [first, first] }),
  });
  expect(invalid.status).toBe(400);
  expect(rawReorderPlatformApplicationsManagement).not.toHaveBeenCalled();
  const stale = await router.request(url, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ before, after: [second, first] }),
  });
  expect(stale.status).toBe(409);
  expect(await stale.json()).toEqual({ error: "platform_application_order_changed" });
});

it("requires the signed management claim, a machine subject, and this service's audience", async () => {
  for (const claims of [
    { azp: "another-client", sub: "another-client", "urn:gorth:platform-application:management": undefined },
    { "urn:gorth:platform-application:management": "true" },
    { sub: "sso-admin" },
    { sid: "user-session" },
  ]) {
    const response = await router.request(url, {
      headers: { Authorization: `Bearer ${await sign(claims)}` },
    });
    expect(response.status).toBe(403);
  }
  const response = await router.request(url, {
    headers: { Authorization: `Bearer ${await sign({}, "https://another-service.example")}` },
  });
  expect(response.status).toBe(401);
  expect((await router.request(url, {
    headers: {
      Authorization: `Bearer ${await sign()}`,
      Origin: "https://sso.example",
    },
  })).status).toBe(403);
});
