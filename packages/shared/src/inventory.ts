import { z } from "zod";

export const filamentMaterials = ["PLA", "PETG", "TPU", "ABS", "ASA"] as const;
export type FilamentMaterial = (typeof filamentMaterials)[number];

export const spoolStatuses = ["sealed", "open", "empty"] as const;
export type SpoolStatus = (typeof spoolStatuses)[number];

export const spoolStatusLabels: Record<SpoolStatus, string> = {
  sealed: "Sellado",
  open: "Abierto",
  empty: "Vacío",
};

export const movementKindLabels = {
  print_consume: "Impresión",
  purchase: "Compra",
  adjust: "Ajuste",
  sale: "Venta",
  return: "Devolución",
  failed_print: "Impresión fallida",
  reserve: "Reserva",
  release: "Liberación",
  production: "Producción",
} as const;
export type MovementKind = keyof typeof movementKindLabels;

const hex = z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, "El color debe ser un hex como #1F4FD8.");

/** Convierte "399" o "399.50" (pesos) a centavos. */
const pesos = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Escribe el monto en pesos, por ejemplo 399 o 399.50.")
  .transform((value) => Math.round(Number(value) * 100));

const grams = z.coerce
  .number({ message: "Escribe los gramos con número, por ejemplo 1000." })
  .min(0, "Los gramos no pueden ser negativos.")
  .max(100_000, "Revisa los gramos: el máximo es 100 kg.")
  .transform((value) => Math.round(value * 100) / 100);

export const filamentInputSchema = z.object({
  id: z.string().uuid().optional(),
  material: z.enum(filamentMaterials),
  brand: z.string().trim().min(1, "Escribe la marca.").max(60),
  name: z.string().trim().min(1, "Escribe la línea, por ejemplo PLA Basic.").max(60),
  colorName: z.string().trim().min(1, "Escribe el nombre del color.").max(40),
  colorHex: hex,
  densityGCm3: z.coerce.number().min(0.5, "La densidad mínima es 0.5 g/cm³.").max(3, "La densidad máxima es 3 g/cm³."),
  costPerKg: pesos,
  minGrams: grams,
  isAvailableForCustomers: z.boolean(),
});

export const spoolPurchaseSchema = z.object({
  filamentId: z.string().uuid("Elige el filamento."),
  initialG: grams.refine((value) => value > 0, "Escribe los gramos del carrete, por ejemplo 1000."),
  cost: pesos,
  purchasedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escribe la fecha de compra."),
  note: z.string().trim().max(200).default(""),
});

export const spoolWeightSchema = z.object({
  spoolId: z.string().uuid(),
  remainingG: grams,
  note: z.string().trim().max(200).default("Pesaje del carrete"),
});

export const spoolStateSchema = z.object({
  spoolId: z.string().uuid(),
  status: z.enum(spoolStatuses),
  amsSlot: z.coerce.number().int().min(1).max(4).nullable(),
});

export const stockItemInputSchema = z.object({
  variantId: z.string().uuid("Elige la variante."),
  colorName: z.string().trim().max(40).default(""),
  label: z.string().trim().max(80).default(""),
  minQty: z.coerce.number().int().min(0).max(10_000),
  location: z.string().trim().max(80).default(""),
});

export const stockAdjustSchema = z.object({
  stockItemId: z.string().uuid(),
  delta: z.coerce
    .number({ message: "Escribe cuántas piezas sumar o restar, por ejemplo 3 o -1." })
    .int("Escribe piezas enteras.")
    .refine((value) => value !== 0, "El ajuste debe sumar o restar al menos una pieza."),
  kind: z.enum(["adjust", "return", "purchase", "production"]),
  note: z.string().trim().min(3, "Escribe el motivo del ajuste, por ejemplo «Conteo físico del viernes».").max(200),
});

/** Saldo de filamento por debajo del mínimo. */
export function isFilamentLow(remainingG: number, minGrams: number) {
  return remainingG < minGrams;
}

/** Costo por gramo de un carrete en centavos (§7.3: sale del carrete). */
export function spoolCostPerGramCents(purchaseCostCents: number, initialG: number) {
  return initialG > 0 ? purchaseCostCents / initialG : 0;
}
