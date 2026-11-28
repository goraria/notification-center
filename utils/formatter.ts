import { AuthProvider } from "@/utils/interface";
export { formatCodeDate, formatDate } from "@/utils/temp";

export function stringifyQuery(obj: Record<string, unknown>): string {
  return Object.entries(obj)
    .map(
      ([key, value]) =>
        encodeURIComponent(key) + "=" + encodeURIComponent(String(value)),
    )
    .join("&");
}

export function mapProvider(provider?: string): AuthProvider | null {
  if (!provider) {
    return null;
  }

  const value = provider.toLowerCase();
  if (value.includes("google")) return AuthProvider.google;
  if (value.includes("facebook")) return AuthProvider.facebook;
  if (value.includes("microsoft") || value === "azure")
    return AuthProvider.microsoft;
  if (value.includes("apple")) return AuthProvider.apple;
  if (value === "email") return AuthProvider.email;
  if (value === "phone") return AuthProvider.phone;
  return null;
}

export function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

export function getStringClaim(value: unknown) {
  return typeof value === "string" && value ? value : null;
}

export function getAudienceClaim(value: unknown) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return (
      value.find(
        (audience): audience is string => typeof audience === "string",
      ) ?? null
    );
  }

  return null;
}

export function normalizeOrigin(value: string | undefined | null) {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function splitOrigins(value: string | undefined | null) {
  return (
    value
      ?.split(",")
      .map((origin) => normalizeOrigin(origin.trim()))
      .filter((origin): origin is string => Boolean(origin)) ?? []
  );
}

/** Select only profile fields. No grant/session credential or authorization token. */
export function formatServiceProfile(
  profile: import("@/modules/structure/user-profile").SsoProfile,
) {
  const username = profile.preferred_username?.trim().toLowerCase();
  return {
    externalUserId: profile.sub,
    email: profile.email,
    name: profile.name?.trim() ?? "",
    username: username && /^[a-z0-9._]{5,32}$/.test(username) ? username : null,
    image: profile.picture ?? null,

    lastSeenAt: new Date(),
  };
}
