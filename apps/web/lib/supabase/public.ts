import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@impresiones/shared";

import { supabaseAnonKey, supabaseUrl } from "./env";

/** Cliente anónimo sin cookies para lecturas públicas dentro de `use cache`. */
export function createPublicClient() {
  return createSupabaseClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
