import "server-only";

import { createClient } from "@/lib/supabase/server";

export async function getProductFormOptions() {
  const supabase = await createClient();
  const [{ data: categories }, { data: collections }] = await Promise.all([
    supabase.from("categories").select("id, name").order("sort"),
    supabase.from("collections").select("id, name").order("priority", { ascending: false }),
  ]);
  return { categories: categories ?? [], collections: collections ?? [] };
}
