import type { PricingSettings } from "@impresiones/shared";

import type { SlotGrams } from "@/lib/lab/slice";
import { computeCost, type CostBreakdown } from "@/lib/pricing";

type FilamentCost = { id: string; costPerKgCents: number };

/** Costo de un rebanado. Si el worker no trae `filament_id` por ranura, se usa el orden del filament_map. */
export function costFromSlice(
  slice: { slots: SlotGrams[]; printSeconds: number },
  filaments: FilamentCost[],
  pricing: PricingSettings,
  options: { licenseCentsPerUnit?: number; filamentMap?: Record<string, string> } = {},
): CostBreakdown {
  const mapped = Object.values(options.filamentMap ?? {});
  return computeCost(
    {
      slots: slice.slots.map((slot, index) => ({
        slot: slot.slot,
        modelGrams: slot.modelGrams,
        purgeGrams: slot.purgeGrams,
        costPerKgCents:
          filaments.find((filament) => filament.id === (slot.filamentId ?? mapped[index]))?.costPerKgCents ?? pricing.default_filament_cost_per_kg_cents,
      })),
      printSeconds: slice.printSeconds,
      licenseCentsPerUnit: options.licenseCentsPerUnit ?? 0,
    },
    pricing,
  );
}
