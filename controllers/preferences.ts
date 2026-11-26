import type { ApiContext } from "@/types/auth";
import { getQueryValues, readRequestBody } from "@/utils/request";
import {
  preferenceKeySchema,
  upsertPreferenceSchema,
} from "@/schemas/preferences";
import {
  rawDeletePreference as deletePreferenceServices,
  rawListPreferences as listPreferencesServices,
  rawUpsertPreference as upsertPreferenceServices,
} from "@/models/notification-preferences";

export async function actListPreferences(context: ApiContext) {
  return context.json(await listPreferencesServices(context.get("auth")!), {
    headers: { "content-type": "application/json; charset=UTF-8" },
  });
}
export async function actUpsertPreference(context: ApiContext) {
  const input = upsertPreferenceSchema.parse(await readRequestBody(context.req));
  return context.json(
    await upsertPreferenceServices(input, context.get("auth")!),
    { headers: { "content-type": "application/json; charset=UTF-8" } },
  );
}
export async function actDeletePreference(context: ApiContext) {
  const { type, channel } = preferenceKeySchema.parse(getQueryValues(context.req.raw));
  await deletePreferenceServices(type, channel, context.get("auth")!);
  return new Response(null, { status: 204 });
}
