import "server-only";

import type { PricingSettings } from "@impresiones/shared";

import { loadFilaments } from "@/lib/lab/data";
import { parseGramsBySlot } from "@/lib/lab/slice";
import { parseStl } from "@/lib/mesh/stl";
import { calibrate, quoteFromVolume, type Calibration, type VolumeQuote } from "@/lib/pricing";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export const MAX_QUOTE_BYTES = 60 * 1024 * 1024;

/** Calibra gramos y tiempo con los rebanados reales (§9.3). RLS: si el rol no ve rebanados, usa la configuración. */
export async function loadCalibration(supabase: Client, pricing: PricingSettings): Promise<Calibration> {
  const [{ data }, filaments] = await Promise.all([
    supabase
      .from("slice_results")
      .select("model_grams, print_seconds, grams_by_slot, model_versions ( volume_mm3 )")
      .is("draft_id", null)
      .eq("source", "orcaslicer")
      .order("created_at", { ascending: false })
      .limit(200),
    loadFilaments(supabase),
  ]);
  const samples = (data ?? []).flatMap((row) => {
    const volume = row.model_versions?.volume_mm3;
    if (!volume) return [];
    const firstFilament = parseGramsBySlot(row.grams_by_slot)[0]?.filamentId;
    const density = filaments.find((filament) => filament.id === firstFilament)?.densityGCm3 ?? pricing.default_density_g_cm3;
    return [{ volumeCm3: volume / 1000, densityGCm3: density, modelGrams: Number(row.model_grams), printSeconds: row.print_seconds }];
  });
  return calibrate(samples, pricing);
}

export type StlQuote = { volumeCm3: number; bboxMm: { x: number; y: number; z: number }; fits: boolean; quote: VolumeQuote; calibration: Calibration };

export function quoteStl(bytes: Uint8Array, pricing: PricingSettings, calibration: Calibration, options: { qty?: number; costPerKgCents?: number; densityGCm3?: number } = {}): StlQuote {
  const mesh = parseStl(bytes);
  const volumeCm3 = Math.abs(mesh.volumeMm3) / 1000;
  return {
    volumeCm3,
    bboxMm: mesh.bboxMm,
    fits: mesh.bboxMm.x <= 256 && mesh.bboxMm.y <= 256 && mesh.bboxMm.z <= 256,
    quote: quoteFromVolume({ volumeCm3, qty: options.qty, costPerKgCents: options.costPerKgCents, densityGCm3: options.densityGCm3 }, calibration, pricing),
    calibration,
  };
}
