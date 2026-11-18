/** En Docker el servidor llega a Supabase por la red interna (`SUPABASE_URL`); el navegador, por la pública. */
export function supabaseUrl() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    throw new Error(
      "Falta NEXT_PUBLIC_SUPABASE_URL. Copia .env.example a apps/web/.env.local con los valores de `supabase start`.",
    );
  }
  return url;
}

export function supabaseAnonKey() {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) {
    throw new Error(
      "Falta NEXT_PUBLIC_SUPABASE_ANON_KEY. Copia .env.example a apps/web/.env.local con los valores de `supabase start`.",
    );
  }
  return key;
}
