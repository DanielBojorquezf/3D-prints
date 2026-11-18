import { describe, expect, it } from "vitest";

import { breakdown, localDate, localDateToUtc, periodRange, salesCsv, summarize, type SalesLine } from "./sales";

const line = (overrides: Partial<SalesLine> = {}): SalesLine => ({
  order_id: "o1",
  number: "IMP-000001",
  paid_at: "2026-11-17T18:00:00Z",
  channel: "web",
  status: "paid",
  payment_method: "card",
  product_name: "Llavero",
  variant_name: "1 color",
  sku: "LLA-1",
  qty: 2,
  unit_price_cents: 9900,
  line_total_cents: 19800,
  unit_cost_cents: 3000,
  order_shipping_cents: 0,
  order_discount_cents: 0,
  order_total_cents: 19800,
  ...overrides,
});

describe("periodRange", () => {
  // 17 nov 2026 03:00 UTC = 16 nov 21:00 en CDMX (lunes).
  const now = Date.parse("2026-11-17T03:00:00Z");

  it("hoy usa el día de México, no el de UTC", () => {
    expect(periodRange("today", now)).toEqual({ from: "2026-11-16T06:00:00.000Z", to: "2026-11-17T06:00:00.000Z" });
  });

  it("la semana empieza el lunes", () => {
    expect(periodRange("week", now)).toEqual({ from: "2026-11-16T06:00:00.000Z", to: "2026-11-23T06:00:00.000Z" });
  });

  it("el mes va del día 1 al 1 del siguiente", () => {
    expect(periodRange("month", now)).toEqual({ from: "2026-11-01T06:00:00.000Z", to: "2026-12-01T06:00:00.000Z" });
  });
});

describe("fechas locales", () => {
  it("convierte entre fecha de México y UTC", () => {
    expect(localDateToUtc("2026-11-01")).toBe("2026-11-01T06:00:00.000Z");
    expect(localDateToUtc("2026-11-30", true)).toBe("2026-12-01T06:00:00.000Z");
    expect(localDateToUtc("x")).toBeNull();
    expect(localDate("2026-11-17T03:00:00Z")).toBe("2026-11-16");
  });
});

describe("summarize y breakdown", () => {
  it("suma ventas, costo y margen por pedido único", () => {
    const totals = summarize([line(), line({ order_id: "o2", qty: 1, line_total_cents: 9900 })]);
    expect(totals).toMatchObject({ orders: 2, pieces: 3, salesCents: 29700, costCents: 9000, marginCents: 20700, costKnown: true });
  });

  it("marca el costo como desconocido si el rol no lo puede ver", () => {
    expect(summarize([line({ unit_cost_cents: null })]).costKnown).toBe(false);
  });

  it("agrupa y ordena de mayor a menor venta", () => {
    const result = breakdown([line(), line({ channel: "whatsapp", line_total_cents: 50000 })], (item) => item.channel);
    expect(result.map((item) => item.key)).toEqual(["whatsapp", "web"]);
  });
});

describe("salesCsv", () => {
  it("escapa comas y comillas y neutraliza fórmulas", () => {
    const csv = salesCsv([line({ product_name: 'Llavero "Ana", rojo', variant_name: "=HYPERLINK(1)" })], true);
    const [header, row] = csv.replace("\uFEFF", "").trim().split("\r\n");
    expect(header).toContain("costo_unitario");
    expect(row).toContain('"Llavero ""Ana"", rojo"');
    expect(row).toContain("'=HYPERLINK(1)");
    expect(row).toContain("198.00");
  });

  it("omite las columnas de costo si no se incluyen", () => {
    expect(salesCsv([line()], false)).not.toContain("costo_unitario");
  });
});
