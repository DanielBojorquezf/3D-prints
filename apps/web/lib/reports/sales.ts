/** Agregados de ventas para el dashboard (§7.1) y los reportes (§7.6). Puro: recibe filas de `sales_lines`. */
export type SalesLine = {
  order_id: string;
  number: string;
  paid_at: string;
  channel: string;
  status: string;
  payment_method: string | null;
  product_name: string;
  variant_name: string;
  sku: string;
  qty: number;
  unit_price_cents: number;
  line_total_cents: number;
  unit_cost_cents: number | null;
  order_shipping_cents: number;
  order_discount_cents: number;
  order_total_cents: number;
};

/** México no tiene horario de verano desde 2022: la hora del centro es UTC−6 todo el año. */
const MX_OFFSET_MS = 6 * 3_600_000;

export type Period = "today" | "week" | "month";

/** Inicio (incluido) y fin (excluido) de un periodo en hora del centro de México, en ISO UTC. */
export function periodRange(period: Period, nowMs: number): { from: string; to: string } {
  const local = new Date(nowMs - MX_OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  let startLocal: number;
  let endLocal: number;
  if (period === "today") {
    startLocal = Date.UTC(y, m, d);
    endLocal = Date.UTC(y, m, d + 1);
  } else if (period === "week") {
    const weekday = (local.getUTCDay() + 6) % 7; // lunes = 0
    startLocal = Date.UTC(y, m, d - weekday);
    endLocal = Date.UTC(y, m, d - weekday + 7);
  } else {
    startLocal = Date.UTC(y, m, 1);
    endLocal = Date.UTC(y, m + 1, 1);
  }
  return { from: new Date(startLocal + MX_OFFSET_MS).toISOString(), to: new Date(endLocal + MX_OFFSET_MS).toISOString() };
}

/** "2026-11-01" (fecha local de México) → instante UTC del inicio de ese día. */
export function localDateToUtc(date: string, endOfDay = false) {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d + (endOfDay ? 1 : 0)) + MX_OFFSET_MS).toISOString();
}

export function localDate(iso: string) {
  return new Date(new Date(iso).getTime() - MX_OFFSET_MS).toISOString().slice(0, 10);
}

export type Totals = { orders: number; pieces: number; salesCents: number; costCents: number; marginCents: number; costKnown: boolean };

export function summarize(lines: SalesLine[]): Totals {
  const orders = new Set(lines.map((line) => line.order_id));
  const salesCents = lines.reduce((total, line) => total + line.line_total_cents, 0);
  const costKnown = lines.every((line) => line.unit_cost_cents !== null);
  const costCents = lines.reduce((total, line) => total + (line.unit_cost_cents ?? 0) * line.qty, 0);
  return {
    orders: orders.size,
    pieces: lines.reduce((total, line) => total + line.qty, 0),
    salesCents,
    costCents,
    marginCents: salesCents - costCents,
    costKnown,
  };
}

export type Breakdown = { key: string; totals: Totals }[];

export function breakdown(lines: SalesLine[], keyOf: (line: SalesLine) => string): Breakdown {
  const groups = new Map<string, SalesLine[]>();
  for (const line of lines) {
    const key = keyOf(line);
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  return [...groups.entries()]
    .map(([key, group]) => ({ key, totals: summarize(group) }))
    .sort((a, b) => b.totals.salesCents - a.totals.salesCents);
}

const csvCell = (value: string | number | null) => {
  const text = value === null ? "" : String(value);
  // Evita que Excel interprete fórmulas al abrir el archivo.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const pesos = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));

/** CSV para el contador: una fila por artículo vendido, montos en pesos con punto decimal. */
export function salesCsv(lines: SalesLine[], includeCosts: boolean) {
  const header = [
    "pedido",
    "fecha_pago",
    "canal",
    "estado",
    "metodo_pago",
    "sku",
    "producto",
    "variante",
    "piezas",
    "precio_unitario",
    "importe",
    ...(includeCosts ? ["costo_unitario", "costo_total", "margen"] : []),
    "envio_pedido",
    "descuento_pedido",
    "total_pedido",
  ];
  const rows = lines.map((line) => [
    line.number,
    localDate(line.paid_at),
    line.channel,
    line.status,
    line.payment_method ?? "",
    line.sku,
    line.product_name,
    line.variant_name,
    line.qty,
    pesos(line.unit_price_cents),
    pesos(line.line_total_cents),
    ...(includeCosts
      ? [
          pesos(line.unit_cost_cents),
          pesos(line.unit_cost_cents === null ? null : line.unit_cost_cents * line.qty),
          pesos(line.unit_cost_cents === null ? null : line.line_total_cents - line.unit_cost_cents * line.qty),
        ]
      : []),
    pesos(line.order_shipping_cents),
    pesos(line.order_discount_cents),
    pesos(line.order_total_cents),
  ]);
  return "\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
