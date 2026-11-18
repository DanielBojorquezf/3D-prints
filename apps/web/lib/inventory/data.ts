import "server-only";

import { isFilamentLow } from "@impresiones/shared";

import { createClient } from "@/lib/supabase/server";

export type FilamentRow = {
  id: string;
  material: string;
  brand: string;
  name: string;
  color_name: string;
  color_hex: string;
  density_g_cm3: number;
  cost_per_kg_cents: number;
  is_available_for_customers: boolean;
  min_grams: number;
  archived_at: string | null;
  remainingG: number;
  spoolCount: number;
  low: boolean;
};

export type SpoolRow = {
  id: string;
  filament_id: string;
  initial_g: number;
  remaining_g: number;
  purchase_cost_cents: number;
  purchased_at: string;
  ams_slot: number | null;
  status: "sealed" | "open" | "empty";
  note: string;
  filament: { color_name: string; color_hex: string; material: string; brand: string; name: string } | null;
};

export type StockRow = {
  id: string;
  variant_id: string;
  params: { colorName?: string } | null;
  label: string;
  qty_on_hand: number;
  qty_reserved: number;
  min_qty: number;
  location: string;
  productName: string;
  variantName: string;
  sku: string;
  available: number;
  low: boolean;
};

export async function getSpools(includeEmpty = false): Promise<SpoolRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("spools")
    .select(
      "id, filament_id, initial_g, remaining_g, purchase_cost_cents, purchased_at, ams_slot, status, note, filament:filaments ( color_name, color_hex, material, brand, name )",
    )
    .order("ams_slot", { ascending: true, nullsFirst: false })
    .order("purchased_at", { ascending: true });
  if (!includeEmpty) query = query.neq("status", "empty");
  const { data, error } = await query;
  if (error) throw new Error(`No se pudieron leer los carretes: ${error.message}`);
  return (data ?? []).map((row) => ({ ...row, initial_g: Number(row.initial_g), remaining_g: Number(row.remaining_g) })) as SpoolRow[];
}

export async function getFilaments(includeArchived = false): Promise<FilamentRow[]> {
  const supabase = await createClient();
  let query = supabase.from("filaments").select("*").order("sort").order("color_name");
  if (!includeArchived) query = query.is("archived_at", null);
  const [{ data, error }, spools] = await Promise.all([query, getSpools()]);
  if (error) throw new Error(`No se pudieron leer los filamentos: ${error.message}`);
  return (data ?? []).map((filament) => {
    const own = spools.filter((spool) => spool.filament_id === filament.id);
    const remainingG = Math.round(own.reduce((total, spool) => total + spool.remaining_g, 0) * 100) / 100;
    const minGrams = Number(filament.min_grams);
    return {
      id: filament.id,
      material: filament.material,
      brand: filament.brand,
      name: filament.name,
      color_name: filament.color_name,
      color_hex: filament.color_hex,
      density_g_cm3: Number(filament.density_g_cm3),
      cost_per_kg_cents: filament.cost_per_kg_cents,
      is_available_for_customers: filament.is_available_for_customers,
      min_grams: minGrams,
      archived_at: filament.archived_at,
      remainingG,
      spoolCount: own.length,
      low: !filament.archived_at && isFilamentLow(remainingG, minGrams),
    };
  });
}

export async function getStockItems(): Promise<StockRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_items")
    .select("id, variant_id, params, label, qty_on_hand, qty_reserved, min_qty, location, variants ( name, sku, products ( name ) )")
    .order("created_at");
  if (error) throw new Error(`No se pudo leer el inventario: ${error.message}`);
  return (data ?? []).map((row) => {
    const available = row.qty_on_hand - row.qty_reserved;
    return {
      id: row.id,
      variant_id: row.variant_id,
      params: row.params as StockRow["params"],
      label: row.label,
      qty_on_hand: row.qty_on_hand,
      qty_reserved: row.qty_reserved,
      min_qty: row.min_qty,
      location: row.location,
      productName: row.variants?.products?.name ?? "",
      variantName: row.variants?.name ?? "",
      sku: row.variants?.sku ?? "",
      available,
      low: available < row.min_qty,
    };
  });
}

export async function getReconciliationIssues() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_reconciliation").select("*");
  if (error) return [];
  return (data ?? []).filter(
    (row) => Number(row.difference ?? 0) !== 0 || Number(row.reserved ?? 0) !== Number(row.ledger_reserved ?? 0),
  );
}

export function stockLabel(row: Pick<StockRow, "productName" | "variantName" | "label" | "params">) {
  return [row.productName, row.variantName, row.params?.colorName, row.label].filter(Boolean).join(" · ");
}
