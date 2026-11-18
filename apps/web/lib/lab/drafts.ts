import "server-only";

import {
  applyEditPayloadSchema,
  operationSchema,
  toWorkerFilamentMap,
  validateOperations,
  type Manifest,
  type Operation,
  type ParamValue,
  type ValidationResult,
} from "@impresiones/shared";
import { z } from "zod";

import { toJson } from "@/lib/lab/json";
import type { ModelState } from "@/lib/lab/state";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;
type State = NonNullable<ModelState>;

export function validateForState(state: State, operations: Operation[], base?: { params: Record<string, ParamValue>; filamentMap: Record<string, string> }): ValidationResult {
  if (!state.manifest) {
    return {
      ok: false,
      errors: ["Este modelo paramétrico no tiene manifiesto. Plantillízalo antes de editarlo."],
      warnings: [],
      params: state.params,
      filamentMap: state.filamentMap,
      scale: { x: 1, y: 1, z: 1 },
    };
  }
  return validateOperations(state.manifest, operations, {
    actor: "staff",
    params: base?.params ?? state.params,
    filamentMap: base?.filamentMap ?? state.filamentMap,
    filaments: state.filaments,
    bboxMm: state.bbox,
  });
}

export type DraftResult =
  | { ok: true; draftId: string; jobId: string; warnings: string[]; validation: ValidationResult }
  | { ok: false; errors: string[] };

/** Crea un borrador y encola `apply_edit`. Nunca crea una versión: eso solo lo hace una persona. */
export async function createDraft(supabase: Client, state: State, operations: Operation[]): Promise<DraftResult> {
  const validation = validateForState(state, operations);
  if (!validation.ok) return { ok: false, errors: validation.errors };

  const { data: draft, error } = await supabase
    .from("model_drafts")
    .insert({
      model_id: state.model.id,
      base_version_id: state.version.id,
      params: toJson(validation.params),
      operations: toJson(operations),
      status: "pending",
      warnings: toJson(validation.warnings),
    })
    .select("id")
    .single();
  if (error) return { ok: false, errors: [`No se creó el borrador: ${error.message}`] };

  const payload = applyEditPayloadSchema.parse({
    draft_id: draft.id,
    model_version_id: state.version.id,
    params: validation.params,
    filament_map: toWorkerFilamentMap(validation.filamentMap),
    operations,
  });
  const { data: job, error: jobError } = await supabase
    .from("jobs")
    .insert({
      type: "apply_edit",
      payload: toJson(payload),
      model_id: state.model.id,
      model_version_id: state.version.id,
      priority: 5,
      timeout_seconds: 300,
    })
    .select("id")
    .single();
  if (jobError) return { ok: false, errors: [`Borrador creado, pero no se encoló la edición: ${jobError.message}`] };
  await supabase.from("model_drafts").update({ job_id: job.id }).eq("id", draft.id);
  return { ok: true, draftId: draft.id, jobId: job.id, warnings: validation.warnings, validation };
}

const storedOperations = z.array(operationSchema);

/** Manifiesto de la versión nueva: los valores del borrador pasan a ser los valores por defecto. */
export function manifestFromDraft(base: Manifest, params: Record<string, ParamValue>, filamentMap: Record<string, string>): Manifest {
  const next: Manifest = structuredClone(base);
  for (const [key, value] of Object.entries(params)) {
    const def = next.params[key];
    if (!def || def.type === "image") continue;
    if (def.type === "number" && typeof value === "number") def.default = value;
    if ((def.type === "string" || def.type === "enum") && typeof value === "string") def.default = value;
    if (def.type === "boolean" && typeof value === "boolean") def.default = value;
  }
  next.parts = next.parts.map((part) => (filamentMap[part.id] ? { ...part, default_filament: filamentMap[part.id] } : part));
  return next;
}

export function parseStoredOperations(value: unknown): Operation[] {
  const parsed = storedOperations.safeParse(value);
  return parsed.success ? parsed.data : [];
}
