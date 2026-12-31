/**
 * Calculadora de costos del taller (`/admin/calculadora`). TypeScript puro, igual que el motor:
 * toma lo que la persona captura, lo convierte en una configuración temporal y usa `computeCost`
 * y `priceForChannel`, así la calculadora y el resto del sistema nunca dan números distintos.
 */
import {
  energyCentsPerHour,
  type PricingSettings,
  type RoundingMode,
  type SalesChannel,
} from "@impresiones/shared";

import {
  computeCost,
  forQuantity,
  priceAllChannels,
  type CostBreakdown,
  type PriceQuote,
} from "./index";

export type CalculatorMaterial = {
  /** Gramos de la pieza en este color. */
  modelGrams: number;
  /** Gramos de purga por cambios de color (0 si la pieza es de un solo color). */
  purgeGrams: number;
  costPerKgCents: number;
};

export type CalculatorInput = {
  /** De 1 a 4 colores: uno por ranura del AMS. */
  materials: CalculatorMaterial[];
  printMinutes: number;
  /** Piezas iguales. En v1 el total es lineal: N × una pieza. */
  qty: number;

  designMinutes: number;
  postMinutes: number;
  laborRateCentsPerMin: number;

  printerPowerWatts: number;
  electricityCentsPerKwh: number;
  /** Luz + uso de la impresora, todo incluido. El desgaste es lo que queda después de la luz. */
  machineRateCentsPerHour: number;

  packagingCents: number;
  hardwareCents: number;
  otherCents: number;
  licenseCents: number;

  wastePct: number;
  marginPct: number;
  minPriceCents: number;
  rounding: RoundingMode;
};

export type CalculatorResult = {
  /** Configuración con los valores capturados; el desgaste es tarifa de máquina − energía. */
  settings: PricingSettings;
  cost: CostBreakdown;
  /** Un precio por canal, en el orden de la configuración. */
  prices: PriceQuote[];
  qty: number;
};

const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** Valores iniciales de la calculadora a partir de la configuración guardada. */
export function calculatorDefaults(
  settings: PricingSettings,
): Omit<CalculatorInput, "materials" | "printMinutes" | "qty"> {
  return {
    designMinutes: settings.default_design_minutes,
    postMinutes: settings.default_post_minutes,
    laborRateCentsPerMin: settings.labor_rate_cents_per_min,
    printerPowerWatts: settings.printer_power_watts,
    electricityCentsPerKwh: settings.electricity_cents_per_kwh,
    machineRateCentsPerHour: settings.machine_rate_cents_per_hour,
    packagingCents: 0,
    hardwareCents: 0,
    otherCents: 0,
    licenseCents: 0,
    wastePct: settings.waste_pct,
    marginPct: settings.margin_pct,
    minPriceCents: settings.min_order_cents,
    rounding: settings.rounding,
  };
}

/** La configuración guardada con los valores de la calculadora encima. Las comisiones por canal no cambian. */
export function calculatorSettings(input: CalculatorInput, base: PricingSettings): PricingSettings {
  const printer_power_watts = positive(input.printerPowerWatts);
  const electricity_cents_per_kwh = positive(input.electricityCentsPerKwh);
  const machine_rate_cents_per_hour = Math.round(positive(input.machineRateCentsPerHour));
  const energy = Math.round(energyCentsPerHour({ printer_power_watts, electricity_cents_per_kwh }));
  return {
    ...base,
    printer_power_watts,
    electricity_cents_per_kwh,
    machine_rate_cents_per_hour,
    machine_wear_cents_per_hour: Math.max(0, machine_rate_cents_per_hour - energy),
    labor_rate_cents_per_min: positive(input.laborRateCentsPerMin),
    waste_pct: positive(input.wastePct),
    margin_pct: positive(input.marginPct),
    min_order_cents: Math.round(positive(input.minPriceCents)),
    rounding: input.rounding,
  };
}

/** Extras directos de la pieza: empaque + herrajes y consumibles + otros. La licencia va en su propio renglón. */
export function extrasCents(
  input: Pick<CalculatorInput, "packagingCents" | "hardwareCents" | "otherCents">,
): number {
  return Math.round(
    positive(input.packagingCents) + positive(input.hardwareCents) + positive(input.otherCents),
  );
}

export function calculate(input: CalculatorInput, base: PricingSettings): CalculatorResult {
  const settings = calculatorSettings(input, base);
  const cost = computeCost(
    {
      slots: input.materials.slice(0, 4).map((material, index) => ({
        slot: index + 1,
        modelGrams: material.modelGrams,
        purgeGrams: material.purgeGrams,
        costPerKgCents: material.costPerKgCents,
      })),
      printSeconds: positive(input.printMinutes) * 60,
      designMinutes: input.designMinutes,
      postMinutes: input.postMinutes,
      licenseCentsPerUnit: input.licenseCents,
      extrasCentsPerUnit: extrasCents(input),
    },
    settings,
  );
  return {
    settings,
    cost,
    prices: priceAllChannels(cost.costCents, settings),
    qty: Math.max(1, Math.floor(positive(input.qty))),
  };
}

/** Totales de N piezas para un canal. */
export function calculatorTotals(result: CalculatorResult, channel: SalesChannel) {
  const quote = result.prices.find((price) => price.channel === channel) ?? result.prices[0];
  if (!quote) throw new Error("La configuración no tiene canales de venta.");
  return { quote, totals: forQuantity(quote, result.cost.costCents, result.qty) };
}

/** Parte de cada renglón en el costo, en % (suman 100 salvo redondeo). Vacío si el costo es 0. */
export function costShares(
  cost: CostBreakdown,
): { key: "material" | "energy" | "wear" | "labor" | "extras"; cents: number; pct: number }[] {
  if (cost.costCents <= 0) return [];
  const parts = [
    { key: "material" as const, cents: cost.filamentCents },
    { key: "energy" as const, cents: cost.energyCents },
    { key: "wear" as const, cents: cost.wearCents },
    { key: "labor" as const, cents: cost.laborCents },
    { key: "extras" as const, cents: cost.extrasCents + cost.licenseCents },
  ];
  return parts.map((part) => ({
    ...part,
    pct: Math.round((part.cents / cost.costCents) * 1000) / 10,
  }));
}
