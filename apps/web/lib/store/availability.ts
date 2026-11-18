import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { availabilityFor, swatchesOrFallback, type Availability, type Fulfillment, type SwatchColor } from "@/lib/store/availability-rules";
import { createPublicClient } from "@/lib/supabase/public";

/** Etiqueta que invalidan las acciones del inventario y de pedidos. */
export const INVENTORY_TAG = "inventario";

export async function getVariantStock(variantIds: string[]): Promise<Record<string, number>> {
  "use cache";
  cacheTag(INVENTORY_TAG);
  cacheLife("minutes");
  if (variantIds.length === 0) return {};
  const { data, error } = await createPublicClient().rpc("store_variant_stock", { p_variant_ids: variantIds });
  if (error) {
    console.error("No se pudo leer el stock de la tienda", error.message);
    return {};
  }
  return Object.fromEntries((data ?? []).map((row) => [row.variant_id, row.available]));
}

export async function getBacklogDays(): Promise<number> {
  "use cache";
  cacheTag(INVENTORY_TAG);
  cacheLife("minutes");
  const { data, error } = await createPublicClient().rpc("queue_backlog_days");
  if (error) return 0;
  return Number(data ?? 0);
}

export async function getCustomerColors(fallback: SwatchColor[], variantId?: string): Promise<SwatchColor[]> {
  "use cache";
  cacheTag(INVENTORY_TAG);
  cacheLife("minutes");
  const { data, error } = await createPublicClient().rpc("customer_colors", variantId ? { p_variant_id: variantId } : {});
  if (error) {
    console.error("No se pudieron leer los colores disponibles", error.message);
    return fallback;
  }
  return swatchesOrFallback(
    (data ?? []).map((row) => ({ name: row.color_name, hex: row.color_hex })),
    fallback,
  );
}

export async function getProductAvailability(product: {
  fulfillment: Fulfillment;
  leadTimeDays: number;
  variants: { id: string; customizable: boolean }[];
}): Promise<Record<string, Availability>> {
  const [stock, backlogDays] = await Promise.all([
    getVariantStock(product.variants.map((variant) => variant.id)),
    getBacklogDays(),
  ]);
  return Object.fromEntries(
    product.variants.map((variant) => [
      variant.id,
      availabilityFor({
        fulfillment: product.fulfillment,
        customizable: variant.customizable,
        available: stock[variant.id] ?? 0,
        leadTimeDays: product.leadTimeDays,
        backlogDays,
      }),
    ]),
  );
}
