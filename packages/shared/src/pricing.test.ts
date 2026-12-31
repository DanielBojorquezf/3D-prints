import { describe, expect, it } from "vitest";

import {
  defaultPricingSettings,
  energyCentsPerHour,
  machineRateCentsPerHour,
  parsePricingSettings,
  pricingSettingsSchema,
  withMachineRate,
} from "./pricing";

describe("tarifa de máquina", () => {
  const cases: {
    name: string;
    watts: number;
    kwhCents: number;
    wearCents: number;
    energy: number;
    rate: number;
  }[] = [
    {
      name: "valores de fábrica",
      watts: 150,
      kwhCents: 300,
      wearCents: 1455,
      energy: 45,
      rate: 1500,
    },
    { name: "sin luz", watts: 0, kwhCents: 300, wearCents: 800, energy: 0, rate: 800 },
    {
      name: "tarifa de alto consumo",
      watts: 120,
      kwhCents: 650,
      wearCents: 900,
      energy: 78,
      rate: 978,
    },
    {
      name: "redondea al centavo",
      watts: 135,
      kwhCents: 287,
      wearCents: 500,
      energy: 38.745,
      rate: 539,
    },
  ];

  it.each(cases)("$name", ({ watts, kwhCents, wearCents, energy, rate }) => {
    const parts = {
      printer_power_watts: watts,
      electricity_cents_per_kwh: kwhCents,
      machine_wear_cents_per_hour: wearCents,
    };
    expect(energyCentsPerHour(parts)).toBeCloseTo(energy, 6);
    expect(machineRateCentsPerHour(parts)).toBe(rate);
  });

  it("los valores de fábrica cumplen tarifa = desgaste + energía", () => {
    expect(machineRateCentsPerHour(defaultPricingSettings)).toBe(
      defaultPricingSettings.machine_rate_cents_per_hour,
    );
    expect(pricingSettingsSchema.safeParse(defaultPricingSettings).success).toBe(true);
  });

  it("withMachineRate recalcula la tarifa y no toca lo demás", () => {
    const edited = {
      ...defaultPricingSettings,
      electricity_cents_per_kwh: 600,
      machine_rate_cents_per_hour: 1,
    };
    expect(withMachineRate(edited)).toEqual({ ...edited, machine_rate_cents_per_hour: 1545 });
  });
});

describe("parsePricingSettings", () => {
  it("una configuración anterior al desglose conserva su tarifa y deduce el desgaste", () => {
    const stored = {
      machine_rate_cents_per_hour: 1500,
      labor_rate_cents_per_min: 250,
      margin_pct: 100,
    };
    const parsed = parsePricingSettings(stored);
    expect(parsed.machine_rate_cents_per_hour).toBe(1500);
    expect(parsed.machine_wear_cents_per_hour).toBe(1455);
    expect(machineRateCentsPerHour(parsed)).toBe(1500);
    expect(parsed.labor_rate_cents_per_min).toBe(250);
    expect(parsed.margin_pct).toBe(100);
  });

  it("si la tarifa guardada es menor que la luz, el desgaste queda en 0 y la tarifa no cambia", () => {
    const parsed = parsePricingSettings({ machine_rate_cents_per_hour: 20 });
    expect(parsed.machine_rate_cents_per_hour).toBe(20);
    expect(parsed.machine_wear_cents_per_hour).toBe(0);
  });

  it("respeta el desglose guardado", () => {
    const stored = {
      ...defaultPricingSettings,
      printer_power_watts: 200,
      electricity_cents_per_kwh: 500,
      machine_wear_cents_per_hour: 700,
      machine_rate_cents_per_hour: 800,
    };
    expect(parsePricingSettings(stored)).toEqual(stored);
  });

  it("completa con los valores de fábrica cuando no hay nada guardado o el valor no sirve", () => {
    expect(parsePricingSettings(null)).toEqual(defaultPricingSettings);
    expect(parsePricingSettings({ margin_pct: -5 })).toEqual(defaultPricingSettings);
    expect(parsePricingSettings({ campo_desconocido: 1 })).toEqual(defaultPricingSettings);
  });
});
