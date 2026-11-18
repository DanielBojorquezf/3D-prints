import { describe, expect, it } from "vitest";

import { planAlerts, type ScanInput } from "./alert-rules";

const empty: ScanInput = {
  day: "2026-11-17",
  paidOrders: [],
  overCostOrders: [],
  stockItems: [],
  filaments: [],
  failedJobs: [],
  failedPrints: [],
};

describe("planAlerts", () => {
  it("sin datos no hay alertas", () => {
    expect(planAlerts(empty)).toEqual([]);
  });

  it.each([
    [{ qty_on_hand: 5, qty_reserved: 3, min_qty: 2 }, 1],
    [{ qty_on_hand: 5, qty_reserved: 0, min_qty: 2 }, 0],
    [{ qty_on_hand: 0, qty_reserved: 0, min_qty: 0 }, 0],
  ])("stock %j -> %i alertas", (stock, expected) => {
    const alerts = planAlerts({ ...empty, stockItems: [{ id: "s1", label: "Llavero", ...stock }] });
    expect(alerts).toHaveLength(expected);
  });

  it("la alerta de stock se repite por día, la de pedido no", () => {
    const alerts = planAlerts({
      ...empty,
      stockItems: [{ id: "s1", label: "Llavero", qty_on_hand: 1, qty_reserved: 0, min_qty: 2 }],
      paidOrders: [{ id: "o1", number: "IMP-000001", total_cents: 18950 }],
    });
    expect(alerts.map((alert) => alert.dedupeKey)).toEqual([
      "order_paid:o1",
      "low_stock:s1:2026-11-17",
    ]);
    expect(alerts[0].body).toContain("189.50");
  });

  it("filamento debajo del mínimo", () => {
    const alerts = planAlerts({
      ...empty,
      filaments: [
        { id: "f1", color_name: "Rojo", material: "PLA", min_grams: 200, remaining_g: 150.4 },
        { id: "f2", color_name: "Azul", material: "PLA", min_grams: 200, remaining_g: 800 },
      ],
    });
    expect(alerts).toEqual([
      {
        kind: "low_filament",
        title: "Filamento bajo: PLA Rojo",
        body: "Quedan 150 g; el mínimo es 200 g.",
        dedupeKey: "low_filament:f1:2026-11-17",
      },
    ]);
  });

  it("jobs, impresiones fallidas y sobrecosto", () => {
    const kinds = planAlerts({
      ...empty,
      failedJobs: [{ id: "j1", type: "slice", error: "OrcaSlicer salió con 1" }],
      failedPrints: [{ id: "p1", title: "Adorno", failure_reason: null }],
      overCostOrders: [{ id: "o2", number: "IMP-000002", review_reason: null }],
    }).map((alert) => alert.kind);
    expect(kinds).toEqual(["over_cost", "job_failed", "print_failed"]);
  });
});
