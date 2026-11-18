import "server-only";

import { parseShippingSettings, type ShippingSettings } from "@impresiones/shared";

import { createAdminClient } from "@/lib/supabase/admin";

export async function getShippingSettings(): Promise<ShippingSettings> {
  const { data } = await createAdminClient().from("settings").select("value").eq("key", "shipping").maybeSingle();
  return parseShippingSettings(data?.value);
}

/** Vigencia de un pedido sin pagar según el método (OXXO y SPEI: 3 días de la ficha más margen). */
export function expiryFor(method: "card" | "oxxo" | "spei" | "manual", now = Date.now()) {
  const hours = method === "card" ? 24 : method === "manual" ? 72 : 74;
  return new Date(now + hours * 3_600_000).toISOString();
}
