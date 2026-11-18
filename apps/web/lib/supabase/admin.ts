import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@impresiones/shared";

import { supabaseUrl } from "./env";

/** Service role: salta RLS. Solo para acciones sobre auth.users y subidas validadas. */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY en el servidor. Agrégala a apps/web/.env.local.");
  }
  return createSupabaseClient<Database>(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
