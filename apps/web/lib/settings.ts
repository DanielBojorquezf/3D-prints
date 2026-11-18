import "server-only";

import { parseAiSettings, parsePricingSettings, type AiSettings, type PricingSettings } from "@impresiones/shared";

import { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** `settings.pricing` validado con Zod; si falta o está incompleto, usa los valores de fábrica. */
export async function getPricingSettings(client?: Client): Promise<PricingSettings> {
  const supabase = client ?? (await createClient());
  const { data } = await supabase.from("settings").select("value").eq("key", "pricing").maybeSingle();
  return parsePricingSettings(data?.value);
}

export async function getAiSettings(client?: Client): Promise<AiSettings> {
  const supabase = client ?? (await createClient());
  const { data } = await supabase.from("settings").select("value").eq("key", "ai").maybeSingle();
  return parseAiSettings(data?.value);
}
