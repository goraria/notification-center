import { and, eq } from "drizzle-orm"
import { database } from "@/database"
import { notificationEndpointsTable } from "@/database/schema"
import { ServiceError } from "@/lib/errors"
import { authUrl } from "@/utils/environment"
import { type AuthContext } from "@/utils/interface"
import { type RegisterEndpointInput } from "@/schemas/endpoints"

/** Reuse SSO's verified email ownership rather than accepting a browser flag. */
export async function rawVerifyEmailEndpoint(
  id: string,
  authorization: string,
  auth: AuthContext,
) {
  const [endpoint] = await database
    .select()
    .from(notificationEndpointsTable)
    .where(
      and(
        eq(notificationEndpointsTable.id, id),
        eq(notificationEndpointsTable.userId, auth.user.id),
      ),
    )
    .limit(1);
  if (!endpoint) throw new ServiceError("notification_endpoint_not_found", 404);
  if (endpoint.channel !== "email" || !authUrl)
    throw new ServiceError("email_endpoint_required", 400);
  const response = await fetch(new URL("/auth/oauth2/userinfo", authUrl), {
    headers: { Authorization: authorization, Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok)
    throw new ServiceError("email_verification_unavailable", 409);
  const profile = (await response.json()) as {
    sub?: unknown;
    email?: unknown;
    email_verified?: unknown;
  };
  if (
    profile.sub !== auth.user.externalUserId ||
    profile.email_verified !== true ||
    typeof profile.email !== "string" ||
    profile.email.toLowerCase() !== endpoint.address.toLowerCase()
  )
    throw new ServiceError("email_not_verified_by_sso", 403);
  const [verified] = await database
    .update(notificationEndpointsTable)
    .set({ isVerified: true, verifiedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(notificationEndpointsTable.id, id),
        eq(notificationEndpointsTable.address, endpoint.address),
        eq(notificationEndpointsTable.userId, auth.user.id),
      ),
    )
    .returning();
  return verified;
}

export async function rawListEndpoints(auth: AuthContext) {
  const rows = await database
    .select()
    .from(notificationEndpointsTable)
    .where(eq(notificationEndpointsTable.userId, auth.user.id));
  return rows.map((endpoint) => ({
    ...endpoint,
    isVerified: Boolean(endpoint.isVerified && endpoint.verifiedAt),
  }));
}

export async function rawRegisterEndpoint(
  input: RegisterEndpointInput,
  auth: AuthContext,
) {
  if (input.channel === "email") {
    input = { ...input, address: input.address.toLowerCase() };
    if (input.address !== auth.user.email.toLowerCase())
      throw new ServiceError("email_endpoint_must_match_account", 403);
  }
  const [existing] = await database
    .select()
    .from(notificationEndpointsTable)
    .where(
      and(
        eq(notificationEndpointsTable.channel, input.channel),
        eq(notificationEndpointsTable.address, input.address),
      ),
    )
    .limit(1);

  if (existing && existing.userId !== auth.user.id) {
    throw new ServiceError("notification_endpoint_already_registered", 409);
  }

  if (existing) {
    const [updated] = await database
      .update(notificationEndpointsTable)
      .set({
        provider: input.provider,
        // Verification is server-owned; updating metadata never proves ownership.
        isVerified: Boolean(existing.isVerified && existing.verifiedAt),
        isEnabled: input.isEnabled,
        metadata: input.metadata,
        updatedAt: new Date(),
      })
      .where(eq(notificationEndpointsTable.id, existing.id))
      .returning();
    return updated;
  }

  const [endpoint] = await database
    .insert(notificationEndpointsTable)
    .values({
      userId: auth.user.id,
      channel: input.channel,
      address: input.address,
      provider: input.provider,
      isVerified: false,
      isEnabled: input.isEnabled,
      metadata: input.metadata,
    })
    .returning();
  return endpoint;
}

export async function rawDeleteEndpoint(id: string, auth: AuthContext) {
  const [endpoint] = await database
    .delete(notificationEndpointsTable)
    .where(
      and(
        eq(notificationEndpointsTable.id, id),
        eq(notificationEndpointsTable.userId, auth.user.id),
      ),
    )
    .returning({ id: notificationEndpointsTable.id });

  if (!endpoint) throw new ServiceError("notification_endpoint_not_found", 404);
}
