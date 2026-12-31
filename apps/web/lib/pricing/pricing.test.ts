import {
  defaultPricingSettings,
  type PricingSettings,
  type RoundingMode,
} from "@impresiones/shared";
import { describe, expect, it } from "vitest";

import {
  calibrate,
  computeCost,
  forQuantity,
  marginReport,
  needsCostReview,
  priceForChannel,
  quoteFromVolume,
  roundPrice,
  type CostInput,
} from "./index";

const settings = defaultPricingSettings;
const pricePerGram: PricingSettings = {
  ...settings,
  machine_rate_cents_per_hour: 0,
  labor_rate_cents_per_min: 0,
  default_post_minutes: 0,
  waste_pct: 0,
  margin_pct: 0,
  min_order_cents: 0,
  rounding: "none",
};

describe("computeCost (§9.2)", () => {
  const cases: {
    name: string;
    input: CostInput;
    settings: PricingSettings;
    expected: Record<string, number>;
  }[] = [
    {
      name: "adorno de 2 colores, 1 h",
      input: {
        slots: [
          { slot: 1, modelGrams: 11.4, purgeGrams: 0, costPerKgCents: 40000 },
          { slot: 2, modelGrams: 2.1, purgeGrams: 3.8, costPerKgCents: 40000 },
        ],
        printSeconds: 3600,
      },
      settings,
      expected: {
        filamentCents: 747,
        machineCents: 1500,
        laborCents: 1500,
        licenseCents: 0,
        costCents: 3747,
      },
    },
    {
      name: "pieza grande de 5 h con 10 min de postproceso",
      input: {
        slots: [{ slot: 1, modelGrams: 120, purgeGrams: 0, costPerKgCents: 45000 }],
        printSeconds: 18000,
        postMinutes: 10,
      },
      settings,
      expected: {
        filamentCents: 5832,
        machineCents: 7500,
        laborCents: 3000,
        licenseCents: 0,
        costCents: 16332,
      },
    },
    {
      name: "con diseño y licencia por unidad",
      input: {
        slots: [{ slot: 1, modelGrams: 20, purgeGrams: 0, costPerKgCents: 40000 }],
        printSeconds: 1800,
        designMinutes: 10,
        licenseCentsPerUnit: 1500,
      },
      settings,
      expected: {
        filamentCents: 864,
        machineCents: 750,
        laborCents: 4500,
        licenseCents: 1500,
        costCents: 7614,
      },
    },
    {
      name: "precio por gramo simple es un caso particular",
      input: {
        slots: [{ slot: 1, modelGrams: 10, purgeGrams: 0, costPerKgCents: 30000 }],
        printSeconds: 5000,
      },
      settings: pricePerGram,
      expected: {
        filamentCents: 300,
        machineCents: 0,
        laborCents: 0,
        licenseCents: 0,
        costCents: 300,
      },
    },
    {
      name: "ignora gramos negativos",
      input: {
        slots: [{ slot: 1, modelGrams: -5, purgeGrams: 0, costPerKgCents: 40000 }],
        printSeconds: -10,
      },
      settings: pricePerGram,
      expected: { filamentCents: 0, machineCents: 0, laborCents: 0, licenseCents: 0, costCents: 0 },
    },
  ];

  it.each(cases)("$name", ({ input, settings: config, expected }) => {
    const result = computeCost(input, config);
    expect({
      filamentCents: result.filamentCents,
      machineCents: result.machineCents,
      laborCents: result.laborCents,
      licenseCents: result.licenseCents,
      costCents: result.costCents,
    }).toEqual(expected);
  });

  it("separa modelo, purga y merma", () => {
    const result = computeCost(cases[0]!.input, settings);
    expect(result.grams).toEqual({ model: 13.5, purge: 3.8, waste: 1.38, total: 18.68 });
  });

  it("es determinista", () => {
    expect(computeCost(cases[0]!.input, settings)).toEqual(computeCost(cases[0]!.input, settings));
  });
});

describe("computeCost: energía, desgaste y extras", () => {
  const oneSlot = (grams: number) => [
    { slot: 1, modelGrams: grams, purgeGrams: 0, costPerKgCents: 40000 },
  ];
  const cases: {
    name: string;
    input: CostInput;
    settings: PricingSettings;
    expected: {
      machineCents: number;
      energyCents: number;
      wearCents: number;
      extrasCents: number;
      costCents: number;
    };
  }[] = [
    {
      name: "1 h con los valores de fábrica: $15.00 de máquina, 45 centavos de luz",
      input: { slots: oneSlot(10), printSeconds: 3600 },
      settings,
      expected: {
        machineCents: 1500,
        energyCents: 45,
        wearCents: 1455,
        extrasCents: 0,
        costCents: 3432,
      },
    },
    {
      name: "5 h: la luz crece con las horas y la máquina sigue siendo horas × tarifa",
      input: { slots: oneSlot(10), printSeconds: 18000 },
      settings,
      expected: {
        machineCents: 7500,
        energyCents: 225,
        wearCents: 7275,
        extrasCents: 0,
        costCents: 9432,
      },
    },
    {
      name: "impresora de 1 kW con luz cara",
      input: { slots: oneSlot(10), printSeconds: 7200 },
      settings: {
        ...settings,
        printer_power_watts: 1000,
        electricity_cents_per_kwh: 650,
        machine_wear_cents_per_hour: 350,
        machine_rate_cents_per_hour: 1000,
      },
      expected: {
        machineCents: 2000,
        energyCents: 1300,
        wearCents: 700,
        extrasCents: 0,
        costCents: 3932,
      },
    },
    {
      name: "los extras se suman al costo y no tocan los demás renglones",
      input: { slots: oneSlot(10), printSeconds: 3600, extrasCentsPerUnit: 1250 },
      settings,
      expected: {
        machineCents: 1500,
        energyCents: 45,
        wearCents: 1455,
        extrasCents: 1250,
        costCents: 4682,
      },
    },
    {
      name: "extras negativos se ignoran",
      input: { slots: oneSlot(10), printSeconds: 3600, extrasCentsPerUnit: -500 },
      settings,
      expected: {
        machineCents: 1500,
        energyCents: 45,
        wearCents: 1455,
        extrasCents: 0,
        costCents: 3432,
      },
    },
    {
      name: "si la tarifa guardada es menor que la luz, la luz no pasa del total de máquina",
      input: { slots: oneSlot(10), printSeconds: 3600 },
      settings: { ...settings, machine_rate_cents_per_hour: 30, machine_wear_cents_per_hour: 0 },
      expected: {
        machineCents: 30,
        energyCents: 30,
        wearCents: 0,
        extrasCents: 0,
        costCents: 1962,
      },
    },
    {
      name: "sin tarifa de máquina no hay luz ni desgaste",
      input: { slots: oneSlot(10), printSeconds: 3600 },
      settings: pricePerGram,
      expected: { machineCents: 0, energyCents: 0, wearCents: 0, extrasCents: 0, costCents: 400 },
    },
  ];

  it.each(cases)("$name", ({ input, settings: config, expected }) => {
    const result = computeCost(input, config);
    expect({
      machineCents: result.machineCents,
      energyCents: result.energyCents,
      wearCents: result.wearCents,
      extrasCents: result.extrasCents,
      costCents: result.costCents,
    }).toEqual(expected);
  });

  it("energía + desgaste siempre es el renglón de máquina", () => {
    for (const seconds of [1, 59, 600, 3599, 3600, 12_345, 86_400]) {
      const result = computeCost({ slots: oneSlot(1), printSeconds: seconds }, settings);
      expect(result.energyCents + result.wearCents).toBe(result.machineCents);
    }
  });
});

describe("roundPrice", () => {
  const cases: [number, RoundingMode, number][] = [
    [18234, "to_9", 18900],
    [18900, "to_9", 18900],
    [18901, "to_9", 19900],
    [24100, "to_9", 24900],
    [24001, "to_10", 25000],
    [12345, "to_peso", 12400],
    [12300, "to_peso", 12300],
    [12345, "none", 12345],
    [12345.2, "none", 12346],
  ];
  it.each(cases)("%i con %s da %i", (cents, mode, expected) => {
    expect(roundPrice(cents, mode)).toBe(expected);
  });
});

describe("priceForChannel", () => {
  const cases: {
    cost: number;
    channel: "web" | "mercadolibre";
    config: PricingSettings;
    price: number;
    base: number;
  }[] = [
    { cost: 3747, channel: "web", config: settings, base: 9900, price: 9900 },
    { cost: 3747, channel: "mercadolibre", config: settings, base: 9900, price: 12900 },
    { cost: 16332, channel: "web", config: settings, base: 35930, price: 36900 },
    { cost: 300, channel: "web", config: pricePerGram, base: 300, price: 300 },
  ];
  it.each(cases)("costo $cost en $channel", ({ cost, channel, config, price, base }) => {
    const quote = priceForChannel(cost, config, channel);
    expect(quote.baseCents).toBe(base);
    expect(quote.priceCents).toBe(price);
    expect(quote.netCents).toBe(price - quote.commissionCents);
    expect(quote.profitCents).toBe(quote.netCents - cost);
    expect(quote.profitPctOnCost).toBe(
      cost > 0 ? Math.round((quote.profitCents / cost) * 1000) / 10 : null,
    );
  });

  it("cambiar el margen cambia el precio sugerido", () => {
    const higher = { ...settings, margin_pct: 300 };
    expect(priceForChannel(16332, higher, "web").priceCents).toBeGreaterThan(
      priceForChannel(16332, settings, "web").priceCents,
    );
  });

  it("multiplica por la cantidad", () => {
    const quote = priceForChannel(3747, settings, "web");
    expect(forQuantity(quote, 3747, 3)).toEqual({
      qty: 3,
      priceCents: 29700,
      costCents: 11241,
      commissionCents: 0,
      profitCents: 18459,
    });
  });
});

describe("marginReport", () => {
  const cases: { price: number; cost: number; status: string }[] = [
    { price: 18900, cost: 3747, status: "ok" },
    { price: 9000, cost: 3747, status: "below_minimum" },
    { price: 3000, cost: 3747, status: "loss" },
    { price: 10000, cost: 6000, status: "below_suggested" },
  ];
  it.each(cases)("precio $price contra costo $cost: $status", ({ price, cost, status }) => {
    expect(marginReport(price, cost, settings).status).toBe(status);
  });
});

describe("needsCostReview", () => {
  it.each([
    [1150, 1000, false],
    [1151, 1000, true],
    [900, 1000, false],
  ])("real %i contra referencia %i", (actual, reference, expected) => {
    expect(needsCostReview(actual, reference, settings)).toBe(expected);
  });
});

describe("cotización por volumen (§9.3)", () => {
  const samples = [10, 20, 30].map((volume) => {
    const grams = volume * 1.24 * 0.4;
    return { volumeCm3: volume, densityGCm3: 1.24, modelGrams: grams, printSeconds: grams * 150 };
  });

  it("calibra el factor de relleno con los rebanados", () => {
    expect(calibrate(samples, settings)).toEqual({
      fillFactor: 0.4,
      secondsPerGram: 150,
      samples: 3,
      meanErrorPct: 0,
    });
  });

  it("con menos de 3 rebanados usa la configuración", () => {
    expect(calibrate(samples.slice(0, 2), settings).fillFactor).toBe(settings.quote_fill_factor);
  });

  it("da un rango alrededor del estimado", () => {
    const quote = quoteFromVolume(
      { volumeCm3: 10 },
      { fillFactor: 0.4, secondsPerGram: 150 },
      settings,
    );
    expect(quote.grams).toBe(4.96);
    expect(quote.printSeconds).toBe(744);
    expect(quote.cost.costCents).toBe(2024);
    expect(quote.price.priceCents).toBe(9900);
    expect(quote.low.priceCents).toBeLessThanOrEqual(quote.price.priceCents);
    expect(quote.high.priceCents).toBeGreaterThanOrEqual(quote.price.priceCents);
  });
});
