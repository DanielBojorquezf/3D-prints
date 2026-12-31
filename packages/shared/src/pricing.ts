import { z } from "zod";

/** `settings.pricing` (spec §9.1). El motor de cálculo vive en apps/web/lib/pricing. */

export const salesChannels = [
  "web",
  "whatsapp",
  "marketplace",
  "mercadolibre",
  "presencial",
] as const;
export type SalesChannel = (typeof salesChannels)[number];

export const channelLabels: Record<SalesChannel, string> = {
  web: "Tienda web",
  whatsapp: "WhatsApp",
  marketplace: "Facebook Marketplace",
  mercadolibre: "Mercado Libre",
  presencial: "Presencial",
};

export const roundingModes = ["none", "to_peso", "to_9", "to_10"] as const;
export type RoundingMode = (typeof roundingModes)[number];

export const roundingLabels: Record<RoundingMode, string> = {
  none: "Sin redondeo",
  to_peso: "Al peso de arriba ($183)",
  to_9: "A terminación 9 ($189, $249)",
  to_10: "A la decena de arriba ($190)",
};

const cents = z.number().int().min(0).max(100_000_000);
const pct = z.number().min(0).max(1000);

export const pricingSettingsSchema = z
  .object({
    /**
     * Tarifa de máquina todo incluido. Es la que usan el motor, `estimate_unit_cost` (SQL) y el worker.
     * Al guardar se recalcula como desgaste + energía (`machineRateCentsPerHour`).
     */
    machine_rate_cents_per_hour: cents,
    /** Consumo promedio de la impresora mientras imprime, en watts. */
    printer_power_watts: z.number().min(0).max(5000),
    /** Precio de la luz por kWh, en centavos. */
    electricity_cents_per_kwh: cents,
    /** Desgaste, mantenimiento y amortización de la impresora por hora, sin la luz. */
    machine_wear_cents_per_hour: cents,
    labor_rate_cents_per_min: cents,
    default_post_minutes: z.number().min(0).max(600),
    default_design_minutes: z.number().min(0).max(600),
    waste_pct: z.number().min(0).max(100),
    margin_pct: pct,
    min_order_cents: cents,
    channels: z.object({
      web: z.number().min(0).max(60),
      whatsapp: z.number().min(0).max(60),
      marketplace: z.number().min(0).max(60),
      mercadolibre: z.number().min(0).max(60),
      presencial: z.number().min(0).max(60),
    }),
    rounding: z.enum(roundingModes),
    cost_overrun_review_pct: z.number().min(0).max(200),
    /** Si un filamento no tiene costo capturado, se usa este. */
    default_filament_cost_per_kg_cents: cents,
    default_density_g_cm3: z.number().min(0.5).max(3),
    /** Cotización por volumen (§9.3): gramos ≈ volumen × densidad × factor. Se recalibra con los rebanados. */
    quote_fill_factor: z.number().min(0.05).max(1),
    quote_seconds_per_gram: z.number().min(10).max(2000),
    quote_range_pct: z.number().min(0).max(100),
  })
  .strict();

export type PricingSettings = z.infer<typeof pricingSettingsSchema>;

export const defaultPricingSettings: PricingSettings = {
  machine_rate_cents_per_hour: 1500,
  printer_power_watts: 150,
  electricity_cents_per_kwh: 300,
  machine_wear_cents_per_hour: 1455,
  labor_rate_cents_per_min: 300,
  default_post_minutes: 5,
  default_design_minutes: 0,
  waste_pct: 8,
  margin_pct: 120,
  min_order_cents: 9900,
  channels: { web: 0, whatsapp: 0, marketplace: 0, mercadolibre: 18, presencial: 0 },
  rounding: "to_9",
  cost_overrun_review_pct: 15,
  default_filament_cost_per_kg_cents: 40000,
  default_density_g_cm3: 1.24,
  quote_fill_factor: 0.45,
  quote_seconds_per_gram: 150,
  quote_range_pct: 20,
};

type MachineParts = Pick<
  PricingSettings,
  "printer_power_watts" | "electricity_cents_per_kwh" | "machine_wear_cents_per_hour"
>;

/** Luz por hora de impresión, en centavos (sin redondear): kW × precio del kWh. */
export function energyCentsPerHour(
  parts: Pick<MachineParts, "printer_power_watts" | "electricity_cents_per_kwh">,
): number {
  return (parts.printer_power_watts / 1000) * parts.electricity_cents_per_kwh;
}

/** Tarifa de máquina por hora = desgaste + energía, en centavos enteros. */
export function machineRateCentsPerHour(parts: MachineParts): number {
  return Math.round(parts.machine_wear_cents_per_hour + energyCentsPerHour(parts));
}

/** Deja `machine_rate_cents_per_hour` igual a la suma de sus partes. Se aplica al guardar la configuración. */
export function withMachineRate(settings: PricingSettings): PricingSettings {
  return { ...settings, machine_rate_cents_per_hour: machineRateCentsPerHour(settings) };
}

/**
 * Acepta valores parciales guardados antes y completa con los de fábrica.
 * Una configuración anterior al desglose de máquina no trae el desgaste: se deduce de la tarifa guardada
 * (tarifa − energía) para que ningún costo cambie al leerla.
 */
export function parsePricingSettings(value: unknown): PricingSettings {
  const base: Record<string, unknown> =
    typeof value === "object" && value !== null ? { ...value } : {};
  const merged = {
    ...defaultPricingSettings,
    ...base,
    channels: {
      ...defaultPricingSettings.channels,
      ...((base as { channels?: object }).channels ?? {}),
    },
  };
  if (
    base.machine_wear_cents_per_hour === undefined &&
    typeof merged.machine_rate_cents_per_hour === "number"
  ) {
    const energy =
      typeof merged.printer_power_watts === "number" &&
      typeof merged.electricity_cents_per_kwh === "number"
        ? Math.round(energyCentsPerHour(merged))
        : 0;
    merged.machine_wear_cents_per_hour = Math.max(merged.machine_rate_cents_per_hour - energy, 0);
  }
  const parsed = pricingSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : defaultPricingSettings;
}
