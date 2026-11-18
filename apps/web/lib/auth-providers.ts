import "server-only";

import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

/** Pregunta a Supabase Auth si el proveedor de Google está activo (config.toml o el dashboard). */
export async function isGoogleEnabled() {
  try {
    const response = await fetch(`${supabaseUrl()}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey() },
      cache: "no-store",
    });
    if (!response.ok) return false;
    const settings = (await response.json()) as { external?: Record<string, boolean> };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}
