import "server-only";

import type { AiSettings } from "@impresiones/shared";

import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

const BUSINESS_TZ = "America/Mexico_City";

/** Inicio del mes en curso en la zona del negocio, como instante UTC. */
export function monthStartUtc(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ, year: "numeric", month: "2-digit" }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  // Ciudad de México no tiene horario de verano desde 2022: UTC−6 fijo.
  return new Date(Date.UTC(year, month - 1, 1, 6, 0, 0)).toISOString();
}

export type SpendStatus = { spentUsd: number; limitUsd: number; pct: number; level: "ok" | "warn" | "blocked"; message: string | null };

export function spendStatus(spentUsd: number, settings: AiSettings): SpendStatus {
  const limit = settings.monthly_limit_usd;
  const pct = limit > 0 ? (spentUsd / limit) * 100 : 0;
  const money = (value: number) => `US$${value.toFixed(2)}`;
  if (limit > 0 && spentUsd >= limit) {
    return { spentUsd, limitUsd: limit, pct, level: "blocked", message: `Se alcanzó el límite mensual de IA (${money(spentUsd)} de ${money(limit)}). Un admin puede subirlo en Configuración › IA.` };
  }
  if (limit > 0 && pct >= settings.warn_at_pct) {
    return { spentUsd, limitUsd: limit, pct, level: "warn", message: `Llevas ${money(spentUsd)} de ${money(limit)} este mes (${Math.round(pct)}%).` };
  }
  return { spentUsd, limitUsd: limit, pct, level: "ok", message: null };
}

export async function monthSpendUsd(supabase: Client): Promise<number> {
  const { data } = await supabase.from("lab_messages").select("cost_usd").gte("created_at", monthStartUtc());
  return (data ?? []).reduce((sum, row) => sum + Number(row.cost_usd ?? 0), 0);
}
