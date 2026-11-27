import { and, eq } from "drizzle-orm";

import { database } from "@/database";
import { notificationPreferencesTable } from "@/database/schema";
import type { UpsertPreferenceInput } from "@/schemas/preferences";
import type { AuthContext } from "@/utils/interface";

export function rawListPreferences(auth: AuthContext) {
  return database
    .select()
    .from(notificationPreferencesTable)
    .where(
      and(
        eq(notificationPreferencesTable.userId, auth.user.id),
        eq(notificationPreferencesTable.application, auth.application),
      ),
    );
}

export async function rawUpsertPreference(
  input: UpsertPreferenceInput,
  auth: AuthContext,
) {
  const [preference] = await database
    .insert(notificationPreferencesTable)
    .values({
      userId: auth.user.id,
      application: auth.application,
      notificationType: input.type,
      channel: input.channel,
      enabled: input.enabled,
      mutedUntil: input.mutedUntil ? new Date(input.mutedUntil) : null,
      metadata: input.metadata,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [
        notificationPreferencesTable.userId,
        notificationPreferencesTable.application,
        notificationPreferencesTable.notificationType,
        notificationPreferencesTable.channel,
      ],
      set: {
        enabled: input.enabled,
        mutedUntil: input.mutedUntil ? new Date(input.mutedUntil) : null,
        metadata: input.metadata,
        updatedAt: new Date(),
      },
    })
    .returning();

  return preference;
}

export async function rawDeletePreference(
  type: string,
  channel: UpsertPreferenceInput["channel"],
  auth: AuthContext,
) {
  await database
    .delete(notificationPreferencesTable)
    .where(
      and(
        eq(notificationPreferencesTable.userId, auth.user.id),
        eq(notificationPreferencesTable.application, auth.application),
        eq(notificationPreferencesTable.notificationType, type),
        eq(notificationPreferencesTable.channel, channel),
      ),
    );
}
