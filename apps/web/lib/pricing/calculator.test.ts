import { defaultPricingSettings, type PricingSettings } from "@impresiones/shared";
import { describe, expect, it } from "vitest";

import {
  calculate,
  calculatorDefaults,
  calculatorSettings,
  calculatorTotals,
  costShares,
  extrasCents,
  type CalculatorInput,
} from "./calculator";
import { computeCost, priceForChannel } from "./index";

const settings = defaultPricingSettings;

const base: CalculatorInput = {
  ...calculatorDefaults(settings),
  materials: [{ modelGrams: 30, purgeGrams: 0, costPerKgCents: 40000 }],
  printMinutes: 90,
  qty: 1,
};

describe("calculate", () => {
  const cases: {
    name: string;
    input: CalculatorInput;
    expected: {
      filament: number;
      energy: number;
      wear: number;
      labor: number;
      extras: number;
      license: number;
      cost: number;
      web: number;
      ml: number;
    };
  }[] = [
    {
      // material 30 × 400/1000 × 1.08 = 12.96; luz 1.5 h × 0.15 kW × 3.00 = 0.675 → 0.68; máquina 1.5 × 15 = 22.50
      name: "pieza de un color, 1 h 30 min, valores de fábrica",
      input: base,
      expected: {
        filament: 1296,
        energy: 68,
        wear: 2182,
        labor: 1500,
        extras: 0,
        license: 0,
        cost: 5046,
        web: 11900,
        ml: 13900,
      },
    },
    {
      // material (12 + 0 + 2.4 + 3.8) × 0.4 × 1.08 → 518 + 268; máquina 85/60 × 15 = 21.25
      name: "adorno de 2 colores con purga, 85 min",
      input: {
        ...base,
        materials: [
          { modelGrams: 12, purgeGrams: 0, costPerKgCents: 40000 },
          { modelGrams: 2.4, purgeGrams: 3.8, costPerKgCents: 40000 },
        ],
        printMinutes: 85,
      },
      expected: {
        filament: 786,
        energy: 64,
        wear: 2061,
        labor: 1500,
        extras: 0,
        license: 0,
        cost: 4411,
        web: 9900,
        ml: 12900,
      },
    },
    {
      // extras 5.00 + 3.50 + 1.25 = 9.75; licencia 15.00
      name: "con empaque, herrajes, otros y licencia",
      input: {
        ...base,
        packagingCents: 500,
        hardwareCents: 350,
        otherCents: 125,
        licenseCents: 1500,
      },
      expected: {
        filament: 1296,
        energy: 68,
        wear: 2182,
        labor: 1500,
        extras: 975,
        license: 1500,
        cost: 7521,
        web: 16900,
        ml: 20900,
      },
    },
    {
      // luz 6 h × 0.2 kW × 6.50 = 7.80; desgaste 6 × 12 = 72.00; trabajo (15 + 10) × 4 = 100.00; material 180 × 0.45 × 1.10 = 89.10
      name: "pieza grande con tarifas propias",
      input: {
        ...base,
        materials: [{ modelGrams: 180, purgeGrams: 0, costPerKgCents: 45000 }],
        printMinutes: 360,
        designMinutes: 15,
        postMinutes: 10,
        laborRateCentsPerMin: 400,
        printerPowerWatts: 200,
        electricityCentsPerKwh: 650,
        machineRateCentsPerHour: 1330,
        wastePct: 10,
        marginPct: 80,
        rounding: "to_10",
      },
      expected: {
        filament: 8910,
        energy: 780,
        wear: 7200,
        labor: 10000,
        extras: 0,
        license: 0,
        cost: 26890,
        web: 49000,
        ml: 60000,
      },
    },
    {
      name: "sin datos todo vale 0 y el precio es el mínimo",
      input: {
        ...base,
        materials: [{ modelGrams: 0, purgeGrams: 0, costPerKgCents: 40000 }],
        printMinutes: 0,
        postMinutes: 0,
      },
      expected: {
        filament: 0,
        energy: 0,
        wear: 0,
        labor: 0,
        extras: 0,
        license: 0,
        cost: 0,
        web: 9900,
        ml: 12900,
      },
    },
  ];

  it.each(cases)("$name", ({ input, expected }) => {
    const result = calculate(input, settings);
    const price = (channel: string) =>
      result.prices.find((quote) => quote.channel === channel)?.priceCents;
    expect({
      filament: result.cost.filamentCents,
      energy: result.cost.energyCents,
      wear: result.cost.wearCents,
      labor: result.cost.laborCents,
      extras: result.cost.extrasCents,
      license: result.cost.licenseCents,
      cost: result.cost.costCents,
      web: price("web"),
      ml: price("mercadolibre"),
    }).toEqual(expected);
  });

  it("con los valores de fábrica da lo mismo que el motor con la configuración guardada", () => {
    const result = calculate(base, settings);
    const engine = computeCost(
      {
        slots: [{ slot: 1, modelGrams: 30, purgeGrams: 0, costPerKgCents: 40000 }],
        printSeconds: 5400,
      },
      settings,
    );
    expect(result.cost).toEqual(engine);
    expect(result.prices.find((quote) => quote.channel === "web")).toEqual(
      priceForChannel(engine.costCents, settings, "web"),
    );
  });

  it("usa como máximo 4 colores", () => {
    const material = { modelGrams: 10, purgeGrams: 0, costPerKgCents: 40000 };
    const result = calculate(
      { ...base, materials: [material, material, material, material, material] },
      settings,
    );
    expect(result.cost.slots).toHaveLength(4);
    expect(result.cost.filamentCents).toBe(432 * 4);
  });
});

describe("calculatorSettings", () => {
  it("la tarifa de máquina es la capturada y el desgaste es lo que queda después de la luz", () => {
    const stored: PricingSettings = {
      ...settings,
      channels: { ...settings.channels, mercadolibre: 22 },
    };
    const result = calculatorSettings(
      {
        ...base,
        printerPowerWatts: 300,
        electricityCentsPerKwh: 500,
        machineRateCentsPerHour: 950,
      },
      stored,
    );
    expect(result.machine_rate_cents_per_hour).toBe(950);
    expect(result.machine_wear_cents_per_hour).toBe(800);
    expect(result.channels).toEqual(stored.channels);
  });

  it("trata vacíos y negativos como 0", () => {
    const result = calculatorSettings(
      {
        ...base,
        marginPct: Number.NaN,
        wastePct: -3,
        minPriceCents: -1,
        machineRateCentsPerHour: Number.NaN,
      },
      settings,
    );
    expect(result).toMatchObject({
      margin_pct: 0,
      waste_pct: 0,
      min_order_cents: 0,
      machine_wear_cents_per_hour: 0,
      machine_rate_cents_per_hour: 0,
    });
  });
});

describe("calculatorTotals", () => {
  it("multiplica por la cantidad", () => {
    const result = calculate({ ...base, qty: 5 }, settings);
    const { quote, totals } = calculatorTotals(result, "mercadolibre");
    expect(quote.priceCents).toBe(13900);
    expect(totals).toEqual({
      qty: 5,
      priceCents: 69500,
      costCents: 25230,
      commissionCents: 12510,
      profitCents: 31760,
    });
  });

  it("la cantidad mínima es 1", () => {
    expect(calculate({ ...base, qty: 0 }, settings).qty).toBe(1);
    expect(calculate({ ...base, qty: Number.NaN }, settings).qty).toBe(1);
    expect(calculate({ ...base, qty: 2.9 }, settings).qty).toBe(2);
  });
});

describe("extrasCents y costShares", () => {
  it("suma empaque, herrajes y otros", () => {
    expect(extrasCents({ packagingCents: 500, hardwareCents: 350, otherCents: 125 })).toBe(975);
    expect(extrasCents({ packagingCents: -500, hardwareCents: Number.NaN, otherCents: 125 })).toBe(
      125,
    );
  });

  it("reparte el costo en porcentajes", () => {
    const shares = costShares(calculate(base, settings).cost);
    expect(shares.map((share) => share.key)).toEqual([
      "material",
      "energy",
      "wear",
      "labor",
      "extras",
    ]);
    expect(shares.map((share) => share.pct)).toEqual([25.7, 1.3, 43.2, 29.7, 0]);
    expect(shares.reduce((sum, share) => sum + share.cents, 0)).toBe(5046);
  });

  it("sin costo no hay reparto", () => {
    const empty = calculate({ ...base, materials: [], printMinutes: 0, postMinutes: 0 }, settings);
    expect(costShares(empty.cost)).toEqual([]);
  });
});
