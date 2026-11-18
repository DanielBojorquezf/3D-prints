import type { InternalAlertKind } from "./internal";

export type ScanInput = {
  /** Fecha del escaneo en YYYY-MM-DD (zona del negocio); las alertas de existencias se repiten una vez al día. */
  day: string;
  paidOrders: { id: string; number: string; total_cents: number }[];
  overCostOrders: { id: string; number: string; review_reason: string | null }[];
  stockItems: {
    id: string;
    label: string;
    qty_on_hand: number;
    qty_reserved: number;
    min_qty: number;
  }[];
  filaments: {
    id: string;
    color_name: string;
    material: string;
    min_grams: number;
    remaining_g: number;
  }[];
  failedJobs: { id: string; type: string; error: string | null }[];
  failedPrints: { id: string; title: string; failure_reason: string | null }[];
};

export type PlannedAlert = {
  kind: InternalAlertKind;
  title: string;
  body: string;
  dedupeKey: string;
  orderId?: string;
};

const pesos = (cents: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(cents / 100);

/** Convierte lo que se leyó de la base en alertas. Puro: sin I/O ni fechas implícitas. */
export function planAlerts(input: ScanInput): PlannedAlert[] {
  const alerts: PlannedAlert[] = [];

  for (const order of input.paidOrders) {
    alerts.push({
      kind: "order_paid",
      title: `Pedido pagado ${order.number}`,
      body: `Entró el pago de ${pesos(order.total_cents)}. Pásalo a la cola.`,
      dedupeKey: `order_paid:${order.id}`,
      orderId: order.id,
    });
  }

  for (const order of input.overCostOrders) {
    alerts.push({
      kind: "over_cost",
      title: `Revisa el costo del pedido ${order.number}`,
      body: order.review_reason || "El costo real superó la referencia por encima del umbral.",
      dedupeKey: `over_cost:${order.id}`,
      orderId: order.id,
    });
  }

  for (const item of input.stockItems) {
    const available = item.qty_on_hand - item.qty_reserved;
    if (item.min_qty > 0 && available <= item.min_qty) {
      alerts.push({
        kind: "low_stock",
        title: `Stock bajo: ${item.label || "producto sin nombre"}`,
        body: `Quedan ${available} disponibles; el mínimo es ${item.min_qty}.`,
        dedupeKey: `low_stock:${item.id}:${input.day}`,
      });
    }
  }

  for (const filament of input.filaments) {
    if (filament.min_grams > 0 && filament.remaining_g < filament.min_grams) {
      alerts.push({
        kind: "low_filament",
        title: `Filamento bajo: ${filament.material} ${filament.color_name}`,
        body: `Quedan ${Math.round(filament.remaining_g)} g; el mínimo es ${Math.round(filament.min_grams)} g.`,
        dedupeKey: `low_filament:${filament.id}:${input.day}`,
      });
    }
  }

  for (const job of input.failedJobs) {
    alerts.push({
      kind: "job_failed",
      title: `Falló un job ${job.type}`,
      body: job.error?.slice(0, 500) || "Sin detalle. Revísalo en el Lab.",
      dedupeKey: `job_failed:${job.id}`,
    });
  }

  for (const print of input.failedPrints) {
    alerts.push({
      kind: "print_failed",
      title: `Falló una impresión: ${print.title || "sin título"}`,
      body: print.failure_reason || "Sin motivo registrado. Revísalo en la cola.",
      dedupeKey: `print_failed:${print.id}`,
    });
  }

  return alerts;
}
