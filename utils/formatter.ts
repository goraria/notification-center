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
