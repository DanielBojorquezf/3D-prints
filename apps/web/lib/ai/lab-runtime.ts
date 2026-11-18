import "server-only";

import type { Operation, PricingSettings } from "@impresiones/shared";

import { requestSliceAction } from "@/app/admin/lab/[id]/actions";
import type { LabToolRuntime, PreviewResult, QuoteResult } from "@/lib/ai/lab-tools";
import { createDraft } from "@/lib/lab/drafts";
import { explainJobError } from "@/lib/lab/job-errors";
import { parseGramsBySlot } from "@/lib/lab/slice";
import { stateForAi, type ModelState } from "@/lib/lab/state";
import { computeCost, priceAllChannels } from "@/lib/pricing";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createLabRuntime(
  supabase: Client,
  state: NonNullable<ModelState> & { manifest: NonNullable<NonNullable<ModelState>["manifest"]> },
  pricing: PricingSettings,
  options: { previewTimeoutMs?: number; sliceTimeoutMs?: number; signal?: AbortSignal } = {},
): LabToolRuntime & { createdDrafts: string[] } {
  const createdDrafts: string[] = [];

  const flush = async (operations: Operation[]): Promise<PreviewResult> => {
    const created = await createDraft(supabase, state, operations);
    if (!created.ok) return { ok: false, message: created.errors.join(" ") };
    createdDrafts.push(created.draftId);
    const deadline = Date.now() + (options.previewTimeoutMs ?? 90_000);
    while (Date.now() < deadline && !options.signal?.aborted) {
      await wait(2000);
      const { data: draft } = await supabase.from("model_drafts").select("status, render_png_path, warnings").eq("id", created.draftId).maybeSingle();
      if (!draft || draft.status === "pending") continue;
      if (draft.status === "failed") {
        const { data: job } = await supabase.from("jobs").select("error").eq("id", created.jobId).maybeSingle();
        return { ok: true, draftId: created.draftId, status: "failed", warnings: created.warnings, error: job?.error ?? "El worker no pudo aplicar el cambio." };
      }
      let image: { base64: string; mediaType: string } | null = null;
      if (draft.render_png_path) {
        const { data: file } = await supabase.storage.from("models").download(draft.render_png_path);
        if (file) image = { base64: Buffer.from(await file.arrayBuffer()).toString("base64"), mediaType: "image/png" };
      }
      const warnings = Array.isArray(draft.warnings) ? draft.warnings.filter((item): item is string => typeof item === "string") : created.warnings;
      return { ok: true, draftId: created.draftId, status: "ready", warnings, image };
    }
    return { ok: true, draftId: created.draftId, status: "pending", warnings: created.warnings, image: null };
  };

  /** El worker decide su propia llave de caché y devuelve `slice_result_id` en el resultado del job. */
  const waitForSlice = async (queued: { id?: string; cached?: boolean }): Promise<string | { error: string } | null> => {
    if (!queued.id) return null;
    if (queued.cached) return queued.id;
    const deadline = Date.now() + (options.sliceTimeoutMs ?? 120_000);
    while (Date.now() < deadline && !options.signal?.aborted) {
      await wait(3000);
      const { data: job } = await supabase.from("jobs").select("status, result, error").eq("id", queued.id).maybeSingle();
      if (!job || job.status === "queued" || job.status === "running") continue;
      if (job.status !== "done") return { error: explainJobError(job.error) };
      const id = (job.result as { slice_result_id?: unknown } | null)?.slice_result_id;
      return typeof id === "string" ? id : { error: "El rebanado terminó sin resultado." };
    }
    return null;
  };

  const quote = async (draftId: string | null, qty: number): Promise<QuoteResult> => {
    const queued = await requestSliceAction({ modelId: state.model.id, versionId: state.version.id, draftId });
    if (!queued.ok) return { ok: false, message: queued.message };
    const sliceId = await waitForSlice(queued);
    if (sliceId && typeof sliceId === "object") return { ok: false, message: sliceId.error };
    if (sliceId) {
      const { data: slice } = await supabase
        .from("slice_results")
        .select("grams_by_slot, total_grams, purge_grams, print_seconds, color_changes")
        .eq("id", sliceId)
        .maybeSingle();
      if (!slice) return { ok: false, message: "No encontré el resultado del rebanado." };
      const slots = parseGramsBySlot(slice.grams_by_slot);
      const mapped = Object.values(state.filamentMap);
      const cost = computeCost(
        {
          slots: slots.map((slot, index) => ({
            slot: slot.slot,
            modelGrams: slot.modelGrams,
            purgeGrams: slot.purgeGrams,
            costPerKgCents:
              state.filaments.find((filament) => filament.id === (slot.filamentId ?? mapped[index]))?.costPerKgCents ?? pricing.default_filament_cost_per_kg_cents,
          })),
          printSeconds: slice.print_seconds,
          licenseCentsPerUnit: state.model.license_cost_cents,
        },
        pricing,
      );
      const prices = priceAllChannels(cost.costCents, pricing);
      return {
        ok: true,
        draftId,
        summary: {
          qty,
          total_g: cost.grams.total,
          purge_g: cost.grams.purge,
          print_minutes: Math.round(slice.print_seconds / 60),
          color_changes: slice.color_changes,
          cost_mxn: cost.costCents / 100,
          prices_mxn: Object.fromEntries(prices.map((price) => [price.channel, (price.priceCents * qty) / 100])),
        },
      };
    }
    return { ok: false, message: "El rebanado sigue en la cola. El costo aparecerá en el panel cuando termine." };
  };

  return {
    state: {
      manifest: state.manifest,
      params: state.params,
      filamentMap: state.filamentMap,
      filaments: state.filaments,
      bboxMm: state.bbox,
      context: stateForAi(state, { params: state.params, filamentMap: state.filamentMap }),
    },
    flush,
    quote,
    createdDrafts,
  };
}
