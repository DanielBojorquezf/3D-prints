/**
 * Motor de costos y precios (spec §9.2). TypeScript puro: sin I/O, sin fechas, sin aleatoriedad.
 * Todo en centavos enteros; los gramos y segundos entran como números.
 */
import {
  energyCentsPerHour,
  type PricingSettings,
  type RoundingMode,
  type SalesChannel,
} from "@impresiones/shared";

export type SlotUsage = {
  slot: number;
  modelGrams: number;
  purgeGrams: number;
  costPerKgCents: number;
};

export type CostInput = {
  slots: SlotUsage[];
  printSeconds: number;
  designMinutes?: number;
  postMinutes?: number;
  licenseCentsPerUnit?: number;
  /** Empaque, herrajes (argollas, imanes), consumibles y cualquier otro gasto directo de la pieza. */
  extrasCentsPerUnit?: number;
};

export type CostBreakdown = {
  filamentCents: number;
  /** Horas × tarifa de máquina. Es la suma de `energyCents` y `wearCents`. */
  machineCents: number;
  /** Parte de la máquina que es luz: horas × kW × precio del kWh. */
  energyCents: number;
  /** Resto de la máquina: desgaste, mantenimiento y amortización. */
  wearCents: number;
  laborCents: number;
  licenseCents: number;
  extrasCents: number;
  costCents: number;
  grams: { model: number; purge: number; waste: number; total: number };
  slots: (SlotUsage & { costCents: number })[];
};

export type PriceQuote = {
  channel: SalesChannel;
  commissionPct: number;
  baseCents: number;
  priceCents: number;
  commissionCents: number;
  netCents: number;
  profitCents: number;
  /** Ganancia sobre el costo, en %. null si el costo es 0. */
  profitPctOnCost: number | null;
  /** Ganancia sobre el neto (precio − comisión), en %. null si el neto es 0. */
  profitPctOnNet: number | null;
};

/** Porcentajes de ganancia con un decimal. */
export function profitPercents(profitCents: number, costCents: number, netCents: number) {
  return {
    profitPctOnCost: costCents > 0 ? Math.round((profitCents / costCents) * 1000) / 10 : null,
    profitPctOnNet: netCents > 0 ? Math.round((profitCents / netCents) * 1000) / 10 : null,
  };
}

const nonNegative = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Costo de una pieza. Los minutos de diseño y postproceso usan los de configuración si no se pasan.
 *
 *   material = Σ (pieza g + purga g) × $/kg ÷ 1000 × (1 + merma)
 *   máquina  = horas × tarifa de máquina   (= energía + desgaste)
 *   trabajo  = (min de diseño + min de postproceso) × $/min
 *   costo    = material + máquina + trabajo + licencia + extras
 */
export function computeCost(input: CostInput, settings: PricingSettings): CostBreakdown {
  const wasteFactor = 1 + settings.waste_pct / 100;
  const slots = input.slots.map((slot) => {
    const grams = nonNegative(slot.modelGrams) + nonNegative(slot.purgeGrams);
    return {
      ...slot,
      costCents: Math.round(((grams * nonNegative(slot.costPerKgCents)) / 1000) * wasteFactor),
    };
  });
  const model = input.slots.reduce((sum, slot) => sum + nonNegative(slot.modelGrams), 0);
  const purge = input.slots.reduce((sum, slot) => sum + nonNegative(slot.purgeGrams), 0);
  const waste = (model + purge) * (settings.waste_pct / 100);

  const filamentCents = slots.reduce((sum, slot) => sum + slot.costCents, 0);
  const hours = nonNegative(input.printSeconds) / 3600;
  const machineCents = Math.round(hours * settings.machine_rate_cents_per_hour);
  // La tarifa de máquina manda (la comparten SQL y el worker); la luz es la parte de ese total que se explica con watts y kWh.
  const energyCents = Math.min(machineCents, Math.round(hours * energyCentsPerHour(settings)));
  const minutes =
    nonNegative(input.designMinutes ?? settings.default_design_minutes) +
    nonNegative(input.postMinutes ?? settings.default_post_minutes);
  const laborCents = Math.round(minutes * settings.labor_rate_cents_per_min);
  const licenseCents = Math.round(nonNegative(input.licenseCentsPerUnit ?? 0));
  const extrasCents = Math.round(nonNegative(input.extrasCentsPerUnit ?? 0));

  return {
    filamentCents,
    machineCents,
    energyCents,
    wearCents: machineCents - energyCents,
    laborCents,
    licenseCents,
    extrasCents,
    costCents: filamentCents + machineCents + laborCents + licenseCents + extrasCents,
    grams: {
      model: round2(model),
      purge: round2(purge),
      waste: round2(waste),
      total: round2(model + purge + waste),
    },
    slots,
  };
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

/** Redondeo comercial hacia arriba: el taller no pierde por redondear. */
export function roundPrice(cents: number, mode: RoundingMode): number {
  const value = Math.max(0, Math.ceil(cents));
  switch (mode) {
    case "none":
      return value;
    case "to_peso":
      return Math.ceil(value / 100) * 100;
    case "to_10":
      return Math.ceil(value / 1000) * 1000;
    case "to_9": {
      const pesos = Math.ceil(value / 100);
      const ending = pesos % 10;
      return (ending === 9 ? pesos : pesos + ((9 - ending + 10) % 10)) * 100;
    }
  }
}

/** precio = redondeo(max(costo × (1 + margen), mínimo) / (1 − comisión)). */
export function priceForChannel(
  costCents: number,
  settings: PricingSettings,
  channel: SalesChannel,
): PriceQuote {
  const commissionPct = settings.channels[channel];
  const baseCents = Math.max(
    Math.round(costCents * (1 + settings.margin_pct / 100)),
    settings.min_order_cents,
  );
  const divisor = 1 - Math.min(commissionPct, 99) / 100;
  const priceCents = roundPrice(baseCents / divisor, settings.rounding);
  const commissionCents = Math.round((priceCents * commissionPct) / 100);
  const netCents = priceCents - commissionCents;
  const profitCents = netCents - costCents;
  return {
    channel,
    commissionPct,
    baseCents,
    priceCents,
    commissionCents,
    netCents,
    profitCents,
    ...profitPercents(profitCents, costCents, netCents),
  };
}

export function priceAllChannels(costCents: number, settings: PricingSettings): PriceQuote[] {
  return (Object.keys(settings.channels) as SalesChannel[]).map((channel) =>
    priceForChannel(costCents, settings, channel),
  );
}

/** Cantidad N en v1: lineal (N × una pieza). El precio unitario ya viene redondeado. */
export function forQuantity(quote: PriceQuote, costCents: number, qty: number) {
  const n = Math.max(1, Math.floor(qty));
  return {
    qty: n,
    priceCents: quote.priceCents * n,
    costCents: costCents * n,
    commissionCents: quote.commissionCents * n,
    profitCents: quote.profitCents * n,
  };
}

export type MarginStatus = "loss" | "below_suggested" | "below_minimum" | "ok";

export type MarginReport = {
  priceCents: number;
  costCents: number;
  commissionCents: number;
  profitCents: number;
  /** Ganancia sobre el costo, en %. null si el costo es 0. */
  marginPct: number | null;
  suggestedCents: number;
  status: MarginStatus;
};

/** Compara el precio publicado con el costo del rebanado de referencia. */
export function marginReport(
  priceCents: number,
  costCents: number,
  settings: PricingSettings,
  channel: SalesChannel = "web",
): MarginReport {
  const commissionCents = Math.round((priceCents * settings.channels[channel]) / 100);
  const profitCents = priceCents - commissionCents - costCents;
  const suggestedCents = priceForChannel(costCents, settings, channel).priceCents;
  const status: MarginStatus =
    profitCents < 0
      ? "loss"
      : priceCents < settings.min_order_cents
        ? "below_minimum"
        : priceCents < suggestedCents
          ? "below_suggested"
          : "ok";
  return {
    priceCents,
    costCents,
    commissionCents,
    profitCents,
    marginPct: profitPercents(profitCents, costCents, priceCents - commissionCents).profitPctOnCost,
    suggestedCents,
    status,
  };
}

/** ¿El costo real de un pedido personalizado supera la referencia más allá del umbral? (§5.6) */
export function needsCostReview(
  actualCostCents: number,
  referenceCostCents: number,
  settings: PricingSettings,
) {
  if (referenceCostCents <= 0) return actualCostCents > 0;
  return actualCostCents > referenceCostCents * (1 + settings.cost_overrun_review_pct / 100);
}

// --- Cotización instantánea por volumen (§9.3) ---

export type CalibrationSample = {
  volumeCm3: number;
  densityGCm3: number;
  modelGrams: number;
  printSeconds: number;
};

export type Calibration = {
  fillFactor: number;
  secondsPerGram: number;
  samples: number;
  meanErrorPct: number | null;
};

/**
 * Regresión por el origen: gramos ≈ factor × (volumen × densidad) y segundos ≈ k × gramos.
 * Con menos de 3 rebanados se queda con los valores de configuración.
 */
export function calibrate(samples: CalibrationSample[], settings: PricingSettings): Calibration {
  const valid = samples.filter(
    (sample) => sample.volumeCm3 > 0 && sample.densityGCm3 > 0 && sample.modelGrams > 0,
  );
  if (valid.length < 3) {
    return {
      fillFactor: settings.quote_fill_factor,
      secondsPerGram: settings.quote_seconds_per_gram,
      samples: valid.length,
      meanErrorPct: null,
    };
  }
  let xy = 0;
  let xx = 0;
  let gs = 0;
  let gg = 0;
  for (const sample of valid) {
    const x = sample.volumeCm3 * sample.densityGCm3;
    xy += x * sample.modelGrams;
    xx += x * x;
    if (sample.printSeconds > 0) {
      gs += sample.modelGrams * sample.printSeconds;
      gg += sample.modelGrams * sample.modelGrams;
    }
  }
  const fillFactor = clamp(xy / xx, 0.05, 1);
  const secondsPerGram = gg > 0 ? clamp(gs / gg, 10, 2000) : settings.quote_seconds_per_gram;
  const errors = valid.map((sample) => {
    const predicted = sample.volumeCm3 * sample.densityGCm3 * fillFactor;
    return Math.abs(predicted - sample.modelGrams) / sample.modelGrams;
  });
  const meanErrorPct =
    Math.round((errors.reduce((sum, value) => sum + value, 0) / errors.length) * 1000) / 10;
  return {
    fillFactor: round4(fillFactor),
    secondsPerGram: Math.round(secondsPerGram),
    samples: valid.length,
    meanErrorPct,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function round4(value: number) {
  return Math.round(value * 10000) / 10000;
}

export type VolumeQuote = {
  grams: number;
  printSeconds: number;
  cost: CostBreakdown;
  price: PriceQuote;
  low: PriceQuote;
  high: PriceQuote;
  rangePct: number;
};

/** Estimado sin rebanar. Se muestra como rango ± `quote_range_pct` y marcado «estimado». */
export function quoteFromVolume(
  input: {
    volumeCm3: number;
    densityGCm3?: number;
    costPerKgCents?: number;
    qty?: number;
    channel?: SalesChannel;
  },
  calibration: Pick<Calibration, "fillFactor" | "secondsPerGram">,
  settings: PricingSettings,
): VolumeQuote {
  const density = input.densityGCm3 ?? settings.default_density_g_cm3;
  const grams = round2(nonNegative(input.volumeCm3) * density * calibration.fillFactor);
  const printSeconds = Math.round(grams * calibration.secondsPerGram);
  const costPerKgCents = input.costPerKgCents ?? settings.default_filament_cost_per_kg_cents;
  const channel = input.channel ?? "web";
  const range = settings.quote_range_pct / 100;
  const costAt = (factor: number) =>
    computeCost(
      {
        slots: [{ slot: 1, modelGrams: grams * factor, purgeGrams: 0, costPerKgCents }],
        printSeconds: printSeconds * factor,
      },
      settings,
    );
  const cost = costAt(1);
  return {
    grams,
    printSeconds,
    cost,
    price: priceForChannel(cost.costCents, settings, channel),
    low: priceForChannel(costAt(1 - range).costCents, settings, channel),
    high: priceForChannel(costAt(1 + range).costCents, settings, channel),
    rangePct: settings.quote_range_pct,
  };
}
