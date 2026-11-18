import { describe, expect, it } from "vitest";

import { availabilityFor, leadDays, swatchesOrFallback } from "./availability-rules";

const base = { customizable: false, available: 0, leadTimeDays: 3, backlogDays: 0 };

describe("availabilityFor", () => {
  it.each([
    { fulfillment: "stock" as const, available: 2, kind: "ready", canBuy: true },
    { fulfillment: "stock" as const, available: 0, kind: "sold_out", canBuy: false },
    { fulfillment: "both" as const, available: 1, kind: "ready", canBuy: true },
    { fulfillment: "both" as const, available: 0, kind: "made_to_order", canBuy: true },
    { fulfillment: "made_to_order" as const, available: 5, kind: "made_to_order", canBuy: true },
  ])("$fulfillment con $available disponibles → $kind", ({ fulfillment, available, kind, canBuy }) => {
    const result = availabilityFor({ ...base, fulfillment, available });
    expect(result.kind).toBe(kind);
    expect(result.canBuy).toBe(canBuy);
  });

  it("los personalizados siempre se imprimen bajo pedido aunque haya stock", () => {
    expect(availabilityFor({ ...base, fulfillment: "stock", customizable: true, available: 9 }).kind).toBe("made_to_order");
  });

  it("suma la carga de la cola a los días de entrega", () => {
    expect(availabilityFor({ ...base, fulfillment: "made_to_order", backlogDays: 1.2 }).label).toBe(
      "Se imprime para ti: listo en 5 días",
    );
    expect(availabilityFor({ ...base, fulfillment: "made_to_order", leadTimeDays: 0 }).label).toBe(
      "Se imprime para ti: listo en 1 día",
    );
  });
});

describe("leadDays", () => {
  it("nunca promete menos de un día ni resta por cola negativa", () => {
    expect(leadDays(0, 0)).toBe(1);
    expect(leadDays(2, -3)).toBe(2);
  });
});

describe("swatchesOrFallback", () => {
  const hero = [{ name: "Azul", hex: "#2443D6" }];
  it("usa los colores del inventario sin repetir nombres", () => {
    expect(
      swatchesOrFallback(
        [
          { name: "Rojo", hex: "#C62828" },
          { name: "rojo", hex: "#C62829" },
        ],
        hero,
      ),
    ).toEqual([{ name: "Rojo", hex: "#C62828" }]);
  });
  it("cae a los colores del hero si no hay filamentos con stock", () => {
    expect(swatchesOrFallback([], hero)).toBe(hero);
  });
});
