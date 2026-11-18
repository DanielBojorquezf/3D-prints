/** Reglas de disponibilidad visibles al cliente (spec §5.5). Puras para poder probarlas. */
export type Fulfillment = "stock" | "made_to_order" | "both";

export type Availability = {
  kind: "ready" | "made_to_order" | "sold_out";
  label: string;
  canBuy: boolean;
  schemaOrg: "https://schema.org/InStock" | "https://schema.org/PreOrder" | "https://schema.org/OutOfStock";
};

export function leadDays(leadTimeDays: number, backlogDays: number) {
  return Math.max(1, leadTimeDays + Math.ceil(Math.max(0, backlogDays)));
}

export function availabilityFor(input: {
  fulfillment: Fulfillment;
  customizable: boolean;
  available: number;
  leadTimeDays: number;
  backlogDays: number;
}): Availability {
  const days = leadDays(input.leadTimeDays, input.backlogDays);
  const madeToOrder: Availability = {
    kind: "made_to_order",
    label: `Se imprime para ti: listo en ${days} ${days === 1 ? "día" : "días"}`,
    canBuy: true,
    schemaOrg: "https://schema.org/PreOrder",
  };
  if (input.customizable || input.fulfillment === "made_to_order") return madeToOrder;
  if (input.available > 0) {
    return { kind: "ready", label: "Listo para entregar", canBuy: true, schemaOrg: "https://schema.org/InStock" };
  }
  if (input.fulfillment === "both") return madeToOrder;
  return { kind: "sold_out", label: "Agotado", canBuy: false, schemaOrg: "https://schema.org/OutOfStock" };
}

export type SwatchColor = { name: string; hex: string };

/** Muestras con stock suficiente; si el inventario aún no tiene filamentos visibles, usa los colores del hero. */
export function swatchesOrFallback(fromStock: SwatchColor[], fallback: SwatchColor[]) {
  const seen = new Set<string>();
  const unique = fromStock.filter((color) => {
    const key = color.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.length > 0 ? unique : fallback;
}
