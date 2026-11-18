import { z } from "zod";

import { salesChannels } from "./pricing";

/** Estados del pedido (spec §7.4). La validación real vive en `transition_order` (SQL); esto es su espejo para la UI. */
export const orderStatuses = [
  "pending_payment",
  "paid",
  "in_queue",
  "printing",
  "post_processing",
  "ready",
  "shipped",
  "delivered",
  "picked_up",
  "cancelled",
  "refunded",
  "expired",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export const orderStatusLabels: Record<OrderStatus, string> = {
  pending_payment: "Pendiente de pago",
  paid: "Pagado",
  in_queue: "En cola",
  printing: "Imprimiendo",
  post_processing: "Acabado",
  ready: "Listo",
  shipped: "Enviado",
  delivered: "Entregado",
  picked_up: "Recogido",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
  expired: "Vencido",
};

export const orderTransitions: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ["paid", "expired", "cancelled"],
  paid: ["in_queue", "ready", "cancelled"],
  in_queue: ["printing", "cancelled"],
  printing: ["in_queue", "post_processing", "cancelled"],
  post_processing: ["ready"],
  ready: ["shipped", "picked_up"],
  shipped: ["delivered"],
  delivered: [],
  picked_up: [],
  cancelled: ["refunded"],
  refunded: [],
  expired: [],
};

export type ShippingMethod = "pickup" | "local_delivery" | "parcel";

/** Transiciones que la persona puede pedir desde el detalle del pedido, según el método de entrega. */
export function nextStatuses(from: OrderStatus, shippingMethod: ShippingMethod): OrderStatus[] {
  return orderTransitions[from].filter((to) => {
    if (to === "picked_up") return shippingMethod === "pickup";
    if (to === "shipped") return shippingMethod !== "pickup";
    return true;
  });
}

export function canTransition(from: OrderStatus, to: OrderStatus, shippingMethod: ShippingMethod) {
  return nextStatuses(from, shippingMethod).includes(to);
}

/** Verbo del botón para cada destino ("los botones dicen lo que hacen"). */
export const transitionActionLabels: Record<OrderStatus, string> = {
  pending_payment: "Marcar pendiente de pago",
  paid: "Marcar pagado",
  in_queue: "Mandar a la cola",
  printing: "Marcar imprimiendo",
  post_processing: "Pasar a acabado",
  ready: "Marcar listo",
  shipped: "Marcar enviado",
  delivered: "Marcar entregado",
  picked_up: "Marcar recogido",
  cancelled: "Cancelar pedido",
  refunded: "Marcar reembolsado",
  expired: "Marcar vencido",
};

export const shippingMethods = ["pickup", "local_delivery", "parcel"] as const;

export const shippingMethodLabels: Record<ShippingMethod, string> = {
  pickup: "Recoger en el taller",
  local_delivery: "Entrega local",
  parcel: "Paquetería",
};

export const paymentMethods = ["card", "oxxo", "spei", "manual"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  card: "Tarjeta de crédito o débito",
  oxxo: "Efectivo en OXXO",
  spei: "Transferencia SPEI",
  manual: "Pagar al recoger o por transferencia directa",
};

export const paymentStatusLabels = {
  pending: "Pendiente",
  in_process: "En revisión",
  approved: "Aprobado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
  expired: "Vencido",
  refunded: "Reembolsado",
} as const;

/** `settings.shipping` (§7.7). */
export const shippingSettingsSchema = z.object({
  pickup: z.object({ enabled: z.boolean(), label: z.string(), details: z.string().default("") }),
  local_delivery: z.object({
    enabled: z.boolean(),
    label: z.string(),
    zones: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), cents: z.number().int().min(0) })),
  }),
  parcel: z.object({ enabled: z.boolean(), label: z.string(), cents: z.number().int().min(0), carrier: z.string().default("") }),
  free_over_cents: z.number().int().min(0).nullable().default(null),
  manual_payment_instructions: z.string().default(""),
});
export type ShippingSettings = z.infer<typeof shippingSettingsSchema>;

export const defaultShippingSettings: ShippingSettings = {
  pickup: { enabled: true, label: "Recoger en el taller", details: "" },
  local_delivery: { enabled: false, label: "Entrega local", zones: [] },
  parcel: { enabled: true, label: "Paquetería a todo México", cents: 18900, carrier: "" },
  free_over_cents: null,
  manual_payment_instructions: "Paga en efectivo al recoger o por transferencia a la cuenta que te enviamos por WhatsApp.",
};

export function parseShippingSettings(value: unknown): ShippingSettings {
  const parsed = shippingSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : defaultShippingSettings;
}

export type ShippingQuote = { ok: true; cents: number; label: string } | { ok: false; message: string };

/** Costo de envío en centavos. Pura: la usan el checkout (cliente), la Server Action y las pruebas. */
export function quoteShipping(
  settings: ShippingSettings,
  method: ShippingMethod,
  zoneId: string | null,
  subtotalCents: number,
): ShippingQuote {
  if (method === "pickup") {
    if (!settings.pickup.enabled) return { ok: false, message: "Recoger en el taller no está disponible por ahora." };
    return { ok: true, cents: 0, label: settings.pickup.label };
  }
  const free = settings.free_over_cents !== null && subtotalCents >= settings.free_over_cents;
  if (method === "local_delivery") {
    if (!settings.local_delivery.enabled) return { ok: false, message: "La entrega local no está disponible por ahora." };
    const zone = settings.local_delivery.zones.find((item) => item.id === zoneId);
    if (!zone) return { ok: false, message: "Elige tu zona de entrega." };
    return { ok: true, cents: free ? 0 : zone.cents, label: `${settings.local_delivery.label} · ${zone.name}` };
  }
  if (!settings.parcel.enabled) return { ok: false, message: "El envío por paquetería no está disponible por ahora." };
  return { ok: true, cents: free ? 0 : settings.parcel.cents, label: settings.parcel.label };
}

export type CartLine = { unitPriceCents: number; qty: number };

export function cartSubtotal(lines: readonly CartLine[]) {
  return lines.reduce((total, line) => total + line.unitPriceCents * line.qty, 0);
}

export function cartCount(lines: readonly { qty: number }[]) {
  return lines.reduce((total, line) => total + line.qty, 0);
}

export function orderTotals(subtotalCents: number, shippingCents: number, discountCents = 0) {
  return {
    subtotalCents,
    shippingCents,
    discountCents,
    totalCents: Math.max(subtotalCents + shippingCents - discountCents, 0),
  };
}

/** Personalización que guarda el carrito. El texto del cliente es dato, nunca instrucción. */
export const cartParamsSchema = z
  .object({
    text: z.string().trim().min(1, "Escribe al menos una letra.").max(40, "El texto puede tener hasta 40 letras.").optional(),
    colorName: z.string().trim().min(1).max(40).optional(),
  })
  .strict();
export type CartParams = z.infer<typeof cartParamsSchema>;

export const addToCartSchema = z.object({
  variantId: z.string().uuid(),
  qty: z.number().int().min(1).max(20),
  params: cartParamsSchema.default({}),
});

const phone = z
  .string()
  .trim()
  .regex(/^[0-9 +()-]{10,20}$/, "Escribe un teléfono de 10 dígitos, por ejemplo 55 1234 5678.");

export const addressSchema = z.object({
  street: z.string().trim().min(2, "Escribe la calle.").max(120),
  extNumber: z.string().trim().min(1, "Escribe el número exterior.").max(20),
  intNumber: z.string().trim().max(20).default(""),
  neighborhood: z.string().trim().min(2, "Escribe la colonia.").max(120),
  city: z.string().trim().min(2, "Escribe la ciudad o municipio.").max(120),
  state: z.string().trim().min(2, "Escribe el estado.").max(60),
  zip: z.string().trim().regex(/^[0-9]{5}$/, "El código postal tiene 5 dígitos."),
  references: z.string().trim().max(300).default(""),
});
export type CheckoutAddress = z.infer<typeof addressSchema>;

export const checkoutSchema = z
  .object({
    name: z.string().trim().min(2, "Escribe tu nombre.").max(120),
    email: z.string().trim().toLowerCase().email("Escribe un correo válido, por ejemplo nombre@correo.com."),
    phone,
    shippingMethod: z.enum(shippingMethods),
    zoneId: z.string().trim().max(40).nullable().default(null),
    address: addressSchema.nullable().default(null),
    paymentMethod: z.enum(paymentMethods),
    notes: z.string().trim().max(500).default(""),
  })
  .superRefine((value, ctx) => {
    if (value.shippingMethod !== "pickup" && !value.address) {
      ctx.addIssue({ code: "custom", path: ["address"], message: "Escribe la dirección de entrega." });
    }
    if (value.shippingMethod === "local_delivery" && !value.zoneId) {
      ctx.addIssue({ code: "custom", path: ["zoneId"], message: "Elige tu zona de entrega." });
    }
  });
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const manualOrderSchema = z.object({
  channel: z.enum(salesChannels),
  name: z.string().trim().min(2, "Escribe el nombre del cliente.").max(120),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("El correo no es válido.")]).default(""),
  phone: z.string().trim().max(20).default(""),
  shippingMethod: z.enum(shippingMethods),
  shippingCents: z.number().int().min(0).max(1_000_000),
  notes: z.string().trim().max(1000).default(""),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid("Elige un producto."),
        qty: z.number().int().min(1).max(100),
        unitPriceCents: z.number().int().min(0).nullable(),
        text: z.string().trim().max(40).default(""),
        colorName: z.string().trim().max(40).default(""),
      }),
    )
    .min(1, "Agrega al menos un artículo."),
  markPaid: z.enum(["no", "cash", "transfer_manual"]).default("no"),
});

/** Eventos que disparan notificaciones al cliente o al equipo (§12). */
export const orderEvents = [
  "order_received",
  "payment_instructions",
  "payment_confirmed",
  "printing",
  "ready",
  "shipped",
  "delivered",
  "picked_up",
  "expired",
  "cancelled",
] as const;
export type OrderEvent = (typeof orderEvents)[number];

/** Notificación que corresponde a llegar a un estado; null si no se avisa. */
export function eventForStatus(status: OrderStatus): OrderEvent | null {
  switch (status) {
    case "paid":
      return "payment_confirmed";
    case "printing":
      return "printing";
    case "ready":
      return "ready";
    case "shipped":
      return "shipped";
    case "delivered":
      return "delivered";
    case "picked_up":
      return "picked_up";
    case "expired":
      return "expired";
    case "cancelled":
      return "cancelled";
    default:
      return null;
  }
}

/** Texto legible de la personalización de un artículo. */
export function describeParams(params: unknown): string {
  if (typeof params !== "object" || params === null) return "";
  const value = params as { text?: unknown; colorName?: unknown };
  return [typeof value.text === "string" ? `«${value.text}»` : null, typeof value.colorName === "string" ? value.colorName : null]
    .filter(Boolean)
    .join(" · ");
}
