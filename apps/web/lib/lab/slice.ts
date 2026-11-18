import { z } from "zod";

/**
 * `slice_results.grams_by_slot` lo escribe el worker. Se aceptan dos formas:
 *   [{ "slot": 1, "filament_id": "…", "model_g": 11.4, "purge_g": 0, "meters": 3.8, "parts": ["base"] }]
 *   { "1": { "filament_id": "…", "model_g": 11.4, "purge_g": 0 } }  o  { "1": 11.4 }
 */
const slotObject = z.object({
  slot: z.coerce.number().int().min(1).max(16).optional(),
  filament_id: z.string().nullish(),
  model_g: z.coerce.number().min(0).default(0),
  purge_g: z.coerce.number().min(0).default(0),
  meters: z.coerce.number().min(0).nullish(),
  parts: z.array(z.string()).optional(),
});

export type SlotGrams = { slot: number; filamentId: string | null; modelGrams: number; purgeGrams: number; parts: string[] };

export function parseGramsBySlot(value: unknown): SlotGrams[] {
  const normalize = (slot: number, item: z.infer<typeof slotObject>): SlotGrams => ({
    slot: item.slot ?? slot,
    filamentId: item.filament_id ?? null,
    modelGrams: item.model_g,
    purgeGrams: item.purge_g,
    parts: item.parts ?? [],
  });
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => {
      const parsed = slotObject.safeParse(entry);
      return parsed.success ? [normalize(index + 1, parsed.data)] : [];
    });
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, entry]) => {
      const slot = Number(key);
      if (!Number.isInteger(slot)) return [];
      if (typeof entry === "number") return [{ slot, filamentId: null, modelGrams: entry, purgeGrams: 0, parts: [] }];
      const parsed = slotObject.safeParse(entry);
      return parsed.success ? [normalize(slot, parsed.data)] : [];
    });
  }
  return [];
}

/**
 * Asigna ranuras del AMS a partir del filament_map (parte → filamento): un filamento por ranura,
 * en el orden de las partes. Más de 4 filamentos quedan en ranuras 5+ (cambio manual de carrete).
 */
export function slotsFromFilamentMap(parts: string[], filamentMap: Record<string, string>) {
  const slots = new Map<string, number>();
  const byPart: Record<string, number> = {};
  for (const part of parts) {
    const filament = filamentMap[part];
    if (!filament) continue;
    if (!slots.has(filament)) slots.set(filament, slots.size + 1);
    byPart[part] = slots.get(filament)!;
  }
  return { byPart, byFilament: Object.fromEntries(slots) as Record<string, number> };
}
