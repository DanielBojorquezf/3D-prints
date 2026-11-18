import "server-only";

import { buildFilaments, type LabFilament } from "@/lib/lab/filaments";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export async function loadFilaments(supabase: Client): Promise<LabFilament[]> {
  const [{ data: rows }, { data: spools }] = await Promise.all([
    supabase
      .from("filaments")
      .select("id, material, name, color_name, color_hex, cost_per_kg_cents, density_g_cm3, is_available_for_customers")
      .is("archived_at", null)
      .order("sort"),
    supabase.from("spools").select("filament_id, remaining_g, status"),
  ]);
  return buildFilaments(rows ?? [], spools ?? []);
}

/** URLs firmadas del bucket privado `models`. Devuelve null para rutas vacías o que fallan. */
export async function signModelPaths(supabase: Client, paths: (string | null | undefined)[], expiresIn = 60 * 30) {
  const unique = [...new Set(paths.filter((path): path is string => Boolean(path)))];
  const result = new Map<string, string>();
  if (unique.length === 0) return result;
  const { data } = await supabase.storage.from("models").createSignedUrls(unique, expiresIn);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) result.set(item.path, item.signedUrl);
  }
  return result;
}

export async function defaultProfile(supabase: Client) {
  const { data } = await supabase
    .from("print_profiles")
    .select("id, name, layer_height_mm, nozzle_mm")
    .order("is_default", { ascending: false })
    .order("name")
    .limit(1)
    .maybeSingle();
  return data;
}
