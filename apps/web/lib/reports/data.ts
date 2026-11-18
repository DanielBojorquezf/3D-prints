import "server-only";

import { createClient } from "@/lib/supabase/server";

import { localDate, localDateToUtc, periodRange, type SalesLine } from "./sales";

export async function getSalesLines(from: string, to: string): Promise<SalesLine[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sales_lines", { p_from: from, p_to: to });
  if (error) throw new Error(`No se pudieron leer las ventas: ${error.message}`);
  return (data ?? []) as SalesLine[];
}

/** Gramos consumidos por material (impresiones y merma) en el periodo. */
export async function getGramsByMaterial(from: string, to: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_movements")
    .select("kind, grams, spools ( filaments ( material ) )")
    .in("kind", ["print_consume", "failed_print"])
    .gte("created_at", from)
    .lt("created_at", to)
    .limit(10_000);
  if (error) return [];
  const totals = new Map<string, { used: number; waste: number }>();
  for (const row of data ?? []) {
    const material = row.spools?.filaments?.material ?? "Otro";
    const current = totals.get(material) ?? { used: 0, waste: 0 };
    const grams = Math.abs(Number(row.grams));
    if (row.kind === "failed_print") current.waste += grams;
    else current.used += grams;
    totals.set(material, current);
  }
  return [...totals.entries()].map(([material, value]) => ({
    material,
    used: Math.round(value.used * 10) / 10,
    waste: Math.round(value.waste * 10) / 10,
  }));
}

/** Lee `desde` y `hasta` (fechas de México) de la URL; por omisión, el mes en curso. */
export function rangeFromParams(params: Record<string, string | string[] | undefined>, nowMs = Date.now()) {
  const month = periodRange("month", nowMs);
  const pick = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(pick("desde")) ? pick("desde") : localDate(month.from);
  const toDate = /^\d{4}-\d{2}-\d{2}$/.test(pick("hasta"))
    ? pick("hasta")
    : localDate(new Date(Date.parse(month.to) - 1).toISOString());
  const from = localDateToUtc(fromDate) ?? month.from;
  const to = localDateToUtc(toDate, true) ?? month.to;
  return { fromDate, toDate, from, to };
}
