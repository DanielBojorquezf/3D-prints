import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { Database } from "@impresiones/shared";
import { cookies } from "next/headers";

import { supabaseAnonKey, supabaseUrl } from "./env";

/** Cliente con la sesión del usuario. RLS decide qué ve. */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components no pueden escribir cookies; proxy.ts refresca la sesión.
        }
      },
    },
  });
}
