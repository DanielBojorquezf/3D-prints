import { describe, expect, it } from "vitest";

import { spoolCostPerGramCents, isFilamentLow } from "./inventory";
import {
  canTransition,
  cartCount,
  cartSubtotal,
  checkoutSchema,
  defaultShippingSettings,
  eventForStatus,
  nextStatuses,
  orderStatuses,
  orderTotals,
  orderTransitions,
  quoteShipping,
  type ShippingSettings,
} from "./orders";

const settings: ShippingSettings = {
  ...defaultShippingSettings,
  local_delivery: {
    enabled: true,
    label: "Entrega local",
    zones: [
      { id: "centro", name: "Zona centro", cents: 5000 },
      { id: "norte", name: "Zona norte", cents: 7000 },
    ],
  },
  parcel: { enabled: true, label: "Paquetería", cents: 18900, carrier: "" },
  free_over_cents: 100000,
};

describe("quoteShipping", () => {
  it.each([
    ["pickup", null, 20000, 0],
    ["local_delivery", "centro", 20000, 5000],
    ["local_delivery", "norte", 20000, 7000],
    ["parcel", null, 20000, 18900],
    ["parcel", null, 100000, 0],
    ["local_delivery", "norte", 150000, 0],
  ] as const)("%s zona %s con subtotal %i cuesta %i", (method, zone, subtotal, expected) => {
    const quote = quoteShipping(settings, method, zone, subtotal);
    expect(quote.ok && quote.cents).toBe(expected);
  });

  it("pide la zona en entrega local", () => {
    expect(quoteShipping(settings, "local_delivery", "lejos", 1000)).toEqual({ ok: false, message: "Elige tu zona de entrega." });
  });

  it("rechaza métodos desactivados", () => {
    const off = { ...settings, parcel: { ...settings.parcel, enabled: false } };
    expect(quoteShipping(off, "parcel", null, 1000).ok).toBe(false);
  });
});

describe("totales del carrito", () => {
  it.each([
    [[], 0, 0],
    [[{ unitPriceCents: 18900, qty: 2 }], 37800, 2],
    [[{ unitPriceCents: 18900, qty: 1 }, { unitPriceCents: 24900, qty: 3 }], 93600, 4],
  ])("líneas %j suman %i en %i piezas", (lines, subtotal, count) => {
    expect(cartSubtotal(lines)).toBe(subtotal);
    expect(cartCount(lines.map((line) => ({ qty: line.qty })))).toBe(count);
  });

  it("calcula el total con envío y descuento sin bajar de cero", () => {
    expect(orderTotals(37800, 18900, 0).totalCents).toBe(56700);
    expect(orderTotals(1000, 0, 5000).totalCents).toBe(0);
  });
});

describe("máquina de estados (espejo de transition_order)", () => {
  it("cada destino es un estado conocido", () => {
    for (const from of orderStatuses) {
      for (const to of orderTransitions[from]) expect(orderStatuses).toContain(to);
    }
  });

  it.each([
    ["pending_payment", "paid", "pickup", true],
    ["pending_payment", "shipped", "parcel", false],
    ["ready", "picked_up", "pickup", true],
    ["ready", "picked_up", "parcel", false],
    ["ready", "shipped", "pickup", false],
    ["ready", "shipped", "local_delivery", true],
    ["cancelled", "refunded", "pickup", true],
    ["refunded", "paid", "pickup", false],
    ["expired", "paid", "pickup", false],
  ] as const)("%s → %s con %s: %s", (from, to, method, allowed) => {
    expect(canTransition(from, to, method)).toBe(allowed);
  });

  it("los estados finales no tienen salida", () => {
    expect(nextStatuses("delivered", "parcel")).toEqual([]);
    expect(nextStatuses("picked_up", "pickup")).toEqual([]);
  });

  it("solo notifica los estados que ve el cliente", () => {
    expect(eventForStatus("paid")).toBe("payment_confirmed");
    expect(eventForStatus("in_queue")).toBeNull();
  });
});

describe("checkoutSchema", () => {
  const base = { name: "Ana", email: "ANA@correo.com", phone: "55 1234 5678", paymentMethod: "oxxo" };

  it("acepta recoger sin dirección", () => {
    const parsed = checkoutSchema.safeParse({ ...base, shippingMethod: "pickup" });
    expect(parsed.success && parsed.data.email).toBe("ana@correo.com");
  });

  it("exige dirección y zona para entrega local", () => {
    const parsed = checkoutSchema.safeParse({ ...base, shippingMethod: "local_delivery" });
    expect(parsed.success).toBe(false);
    const paths = parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["address", "zoneId"]));
  });
});

describe("inventario", () => {
  it("marca el filamento bajo el mínimo", () => {
    expect(isFilamentLow(145, 250)).toBe(true);
    expect(isFilamentLow(640, 250)).toBe(false);
  });

  it("saca el costo por gramo del carrete", () => {
    expect(spoolCostPerGramCents(39900, 1000)).toBeCloseTo(39.9);
    expect(spoolCostPerGramCents(39900, 0)).toBe(0);
  });
});
