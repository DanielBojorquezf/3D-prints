"use server";

import { manifestSchema, operationListSchema, pesosToCents, toWorkerFilamentMap } from "@impresiones/shared";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { catalogRoles, labRoles, requireRole } from "@/lib/auth";
import { createDraft, manifestFromDraft, parseStoredOperations, validateForState } from "@/lib/lab/drafts";
import { sliceCacheKey } from "@/lib/lab/hash";
import { toJson } from "@/lib/lab/json";
import { loadModelState } from "@/lib/lab/state";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: boolean; message: string; errors?: string[]; warnings?: string[]; id?: string; cached?: boolean };

const uuid = z.string().uuid();

function refresh(modelId: string) {
  revalidatePath(`/admin/lab/${modelId}`);
  revalidatePath("/admin/lab");
}

async function nextVersionNumber(supabase: Awaited<ReturnType<typeof createClient>>, modelId: string) {
  const { data } = await supabase.from("model_versions").select("version").eq("model_id", modelId).order("version", { ascending: false }).limit(1);
  return (data?.[0]?.version ?? 0) + 1;
}

/** Formulario generado del manifiesto → borrador + job `apply_edit`. */
export async function createDraftAction(input: { modelId: string; versionId: string; operations: unknown }): Promise<ActionResult> {
  await requireRole(labRoles);
  const ids = z.object({ modelId: uuid, versionId: uuid }).safeParse(input);
  const operations = operationListSchema.safeParse(input.operations);
  if (!ids.success) return { ok: false, message: "Petición inválida. Recarga la página." };
  if (!operations.success) return { ok: false, message: "No hay cambios que aplicar.", errors: operations.error.issues.map((issue) => issue.message) };

  const supabase = await createClient();
  const state = await loadModelState(supabase, ids.data.modelId, ids.data.versionId);
  if (!state) return { ok: false, message: "No encontré el modelo." };
  const result = await createDraft(supabase, state, operations.data);
  refresh(ids.data.modelId);
  if (!result.ok) return { ok: false, message: result.errors[0] ?? "No se pudo crear el borrador.", errors: result.errors };
  return { ok: true, message: "Borrador creado. El worker está aplicando los cambios.", warnings: result.warnings, id: result.draftId };
}

const acceptSchema = z.object({
  draftId: uuid,
  changeSummary: z.string().trim().min(3, "Escribe qué cambió, por ejemplo «Nombre Sofía en rojo, 10% más grande».").max(300),
});

async function acceptDraftInternal(input: z.input<typeof acceptSchema>) {
  const user = await requireRole(labRoles);
  const parsed = acceptSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const supabase = await createClient();
  const { data: draft } = await supabase.from("model_drafts").select("*").eq("id", parsed.data.draftId).maybeSingle();
  if (!draft) return { ok: false as const, message: "No encontré el borrador." };
  if (draft.status === "accepted") return { ok: false as const, message: "Este borrador ya se guardó como versión." };
  if (draft.status !== "ready") {
    return {
      ok: false as const,
      message: draft.status === "failed" ? "El worker no pudo aplicar este borrador. Descártalo y prueba otro cambio." : "Espera a que el worker termine el borrador para guardarlo.",
    };
  }

  const state = await loadModelState(supabase, draft.model_id, draft.base_version_id);
  if (!state?.manifest) return { ok: false as const, message: "La versión base no tiene manifiesto." };
  const operations = parseStoredOperations(draft.operations);
  const validation = validateForState(state, operations);
  if (!validation.ok) return { ok: false as const, message: validation.errors[0] ?? "El borrador ya no es válido." };
  const manifest = state.templated ? manifestFromDraft(state.manifest, validation.params, validation.filamentMap) : null;

  const { data: version, error } = await supabase
    .from("model_versions")
    .insert({
      model_id: draft.model_id,
      version: await nextVersionNumber(supabase, draft.model_id),
      parent_version_id: draft.base_version_id,
      manifest: toJson(manifest ?? {}),
      source_path: state.version.source_path,
      output_3mf_path: draft.output_3mf_path,
      preview_glb_path: draft.preview_glb_path,
      render_png_path: draft.render_png_path,
      bbox_mm: draft.bbox_mm,
      is_manifold: draft.is_manifold,
      created_by: user.id,
      change_summary: parsed.data.changeSummary,
    })
    .select("id, version")
    .single();
  if (error) return { ok: false as const, message: `No se guardó la versión: ${error.message}` };
  await supabase.from("model_drafts").update({ status: "accepted", accepted_version_id: version.id }).eq("id", draft.id);
  refresh(draft.model_id);
  return { ok: true as const, message: `Versión v${version.version} guardada.`, versionId: version.id, modelId: draft.model_id };
}

export async function acceptDraftAction(input: { draftId: string; changeSummary: string }): Promise<ActionResult> {
  const result = await acceptDraftInternal(input);
  return result.ok ? { ok: true, message: result.message, id: result.versionId } : result;
}

export async function discardDraftAction(input: { draftId: string }): Promise<ActionResult> {
  await requireRole(labRoles);
  const id = uuid.safeParse(input.draftId);
  if (!id.success) return { ok: false, message: "Petición inválida." };
  const supabase = await createClient();
  const { data: draft, error } = await supabase
    .from("model_drafts")
    .update({ status: "discarded" })
    .eq("id", id.data)
    .in("status", ["pending", "ready", "failed"])
    .select("model_id, job_id")
    .maybeSingle();
  if (error || !draft) return { ok: false, message: "No se pudo descartar: el borrador ya se guardó o no existe." };
  if (draft.job_id) await supabase.from("jobs").update({ status: "canceled" }).eq("id", draft.job_id).eq("status", "queued");
  refresh(draft.model_id);
  return { ok: true, message: "Borrador descartado." };
}

const variantSchema = z.object({
  draftId: uuid,
  changeSummary: acceptSchema.shape.changeSummary,
  productId: uuid,
  sku: z.string().trim().min(2, "Escribe un SKU.").max(40).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(1, "Escribe el nombre de la variante.").max(80),
  price: pesosToCents,
});

/** Guarda el borrador como versión y crea una variante de producto ligada a ella. */
export async function saveDraftAsVariantAction(input: z.input<typeof variantSchema>): Promise<ActionResult> {
  const user = await requireRole(labRoles);
  if (!(catalogRoles as readonly string[]).includes(user.role ?? "")) {
    return { ok: false, message: "Tu rol puede guardar versiones, pero crear variantes de producto lo hace owner, admin o ventas." };
  }
  const parsed = variantSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const accepted = await acceptDraftInternal({ draftId: parsed.data.draftId, changeSummary: parsed.data.changeSummary });
  if (!accepted.ok) return accepted;

  const supabase = await createClient();
  const { data: version } = await supabase.from("model_versions").select("manifest").eq("id", accepted.versionId).maybeSingle();
  const manifest = manifestSchema.safeParse(version?.manifest);
  const customizable = manifest.success && Object.values(manifest.data.params).some((def) => def.customer_editable);
  const { data: last } = await supabase.from("variants").select("sort").eq("product_id", parsed.data.productId).order("sort", { ascending: false }).limit(1);
  const { error } = await supabase.from("variants").insert({
    product_id: parsed.data.productId,
    sku: parsed.data.sku,
    name: parsed.data.name,
    price_cents: parsed.data.price,
    model_version_id: accepted.versionId,
    customizable,
    sort: (last?.[0]?.sort ?? 0) + 1,
  });
  if (error) {
    const message = error.code === "23505" ? "Ese SKU ya existe. Usa otro." : error.message;
    return { ok: false, message: `La versión se guardó, pero la variante no: ${message}` };
  }
  revalidatePath(`/admin/productos/${parsed.data.productId}`);
  return { ok: true, message: `${accepted.message} Variante ${parsed.data.sku} creada.` };
}

/** Liga una versión con una variante existente (y su rebanado de referencia, si hay). */
export async function linkVersionToVariantAction(input: { modelId: string; versionId: string; variantId: string }): Promise<ActionResult> {
  await requireRole(catalogRoles);
  const parsed = z.object({ modelId: uuid, versionId: uuid, variantId: uuid }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Elige una variante." };
  const supabase = await createClient();
  const { data: slice } = await supabase
    .from("slice_results")
    .select("id")
    .eq("model_version_id", parsed.data.versionId)
    .is("draft_id", null)
    .order("created_at", { ascending: false })
    .limit(1);
  const { data: variant, error } = await supabase
    .from("variants")
    .update({ model_version_id: parsed.data.versionId, ...(slice?.[0] ? { slice_result_id: slice[0].id } : {}) })
    .eq("id", parsed.data.variantId)
    .select("product_id, sku")
    .maybeSingle();
  if (error || !variant) return { ok: false, message: `No se ligó la variante: ${error?.message ?? "no existe"}` };
  refresh(parsed.data.modelId);
  revalidatePath(`/admin/productos/${variant.product_id}`);
  return { ok: true, message: `Variante ${variant.sku} ligada a esta versión${slice?.[0] ? " con su rebanado de referencia" : ""}.` };
}

/** Encola `slice` salvo que ya exista un resultado con la misma llave de caché (§8.8). */
export async function requestSliceAction(input: { modelId: string; versionId: string; draftId?: string | null }): Promise<ActionResult> {
  await requireRole(labRoles);
  const parsed = z.object({ modelId: uuid, versionId: uuid, draftId: uuid.nullish() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Petición inválida." };
  const supabase = await createClient();
  const state = await loadModelState(supabase, parsed.data.modelId, parsed.data.versionId);
  if (!state) return { ok: false, message: "No encontré el modelo." };
  if (!state.profile) return { ok: false, message: "No hay perfil de impresión. Crea uno en print_profiles." };

  let params = state.params;
  let filamentMap = state.filamentMap;
  if (parsed.data.draftId) {
    const { data: draft } = await supabase.from("model_drafts").select("operations, status").eq("id", parsed.data.draftId).maybeSingle();
    if (!draft) return { ok: false, message: "No encontré el borrador." };
    const validation = validateForState(state, parseStoredOperations(draft.operations));
    params = validation.params;
    filamentMap = validation.filamentMap;
  }
  const key = await sliceCacheKey({
    modelVersionId: parsed.data.draftId ? null : state.version.id,
    draftId: parsed.data.draftId ?? null,
    profileId: state.profile.id,
    filamentMap,
    params,
  });
  const { data: cached } = await supabase.from("slice_results").select("id").eq("cache_key", key.cacheKey).maybeSingle();
  if (cached) return { ok: true, message: "Ya estaba rebanado con estos datos; se usa el resultado guardado.", id: cached.id, cached: true };

  const { data: running } = await supabase
    .from("jobs")
    .select("id")
    .eq("type", "slice")
    .in("status", ["queued", "running"])
    .contains("payload", { cache_key: key.cacheKey })
    .limit(1);
  if (running?.[0]) return { ok: true, message: "El rebanado ya está en la cola.", id: running[0].id };

  const { data: job, error } = await supabase
    .from("jobs")
    .insert({
      type: "slice",
      payload: toJson({
        model_version_id: state.version.id,
        draft_id: parsed.data.draftId ?? null,
        profile_id: state.profile.id,
        filament_map: toWorkerFilamentMap(filamentMap),
        params,
        params_hash: key.paramsHash,
        cache_key: key.cacheKey,
      }),
      model_id: state.model.id,
      model_version_id: state.version.id,
      timeout_seconds: 900,
    })
    .select("id")
    .single();
  if (error) return { ok: false, message: `No se encoló el rebanado: ${error.message}` };
  refresh(state.model.id);
  return { ok: true, message: "Rebanado en la cola. Los gramos y el tiempo aparecen aquí al terminar.", id: job.id };
}

export async function retryAnalysisAction(input: { modelId: string; versionId: string }): Promise<ActionResult> {
  await requireRole(labRoles);
  const parsed = z.object({ modelId: uuid, versionId: uuid }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Petición inválida." };
  const supabase = await createClient();
  const { data: version } = await supabase
    .from("model_versions")
    .select("id, source_path, manifest, models ( source_type )")
    .eq("id", parsed.data.versionId)
    .maybeSingle();
  if (!version?.source_path) return { ok: false, message: "Esta versión no tiene archivo. Sube el STL en «Archivo 3D»." };
  const parametric = version.models?.source_type === "parametric";
  const manifest = manifestSchema.safeParse(version.manifest);
  const { error } = await supabase.from("jobs").insert(
    parametric
      ? {
          type: "generate_parametric" as const,
          payload: toJson({ model_version_id: version.id, generator: manifest.success ? manifest.data.generator : version.source_path, params: {} }),
          model_id: parsed.data.modelId,
          model_version_id: version.id,
        }
      : {
          type: "analyze_mesh" as const,
          payload: toJson({ model_version_id: version.id, source_path: version.source_path, source_format: version.source_path.split(".").pop() }),
          model_id: parsed.data.modelId,
          model_version_id: version.id,
        },
  );
  if (error) return { ok: false, message: `No se encoló: ${error.message}` };
  refresh(parsed.data.modelId);
  return { ok: true, message: parametric ? "Generación en la cola." : "Análisis en la cola." };
}

const meshExtensions = ["stl", "3mf", "obj", "step", "stp"] as const;

/** Adjunta un STL (u OBJ, 3MF, STEP) a este modelo, crea la versión y encola la conversión a 3MF. */
export async function attachMeshAction(input: { modelId: string; path: string }): Promise<ActionResult> {
  const user = await requireRole(labRoles);
  const parsed = z.object({ modelId: uuid, path: z.string().trim().min(1).max(300) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Petición inválida." };
  const { modelId, path } = parsed.data;
  const extension = path.toLowerCase().split(".").pop() ?? "";
  if (!path.startsWith("originales/") || !meshExtensions.includes(extension as (typeof meshExtensions)[number])) {
    return { ok: false, message: "Sube un archivo STL, 3MF, STEP u OBJ." };
  }

  const supabase = await createClient();
  const folder = path.split("/").slice(0, 2).join("/");
  const { data: listed } = await supabase.storage.from("models").list(folder);
  if (!listed?.some((object) => `${folder}/${object.name}` === path)) {
    return { ok: false, message: "No encuentro el archivo en Storage. Vuelve a subirlo." };
  }

  const { data: current } = await supabase
    .from("model_versions")
    .select("id, manifest")
    .eq("model_id", modelId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!current) return { ok: false, message: "Este modelo no tiene versión base." };

  const previous = current.manifest;
  const keepManifest =
    previous !== null && typeof previous === "object" && !Array.isArray(previous) && Object.keys(previous).length > 0;

  const label = extension === "stl" ? "STL" : extension.toUpperCase();
  const { data: version, error } = await supabase
    .from("model_versions")
    .insert({
      model_id: modelId,
      version: await nextVersionNumber(supabase, modelId),
      parent_version_id: current.id,
      source_path: path,
      ...(keepManifest ? { manifest: toJson(previous) } : {}),
      created_by: user.id,
      change_summary: `${label} subido. El worker lo convierte a 3MF y genera la vista.`,
    })
    .select("id, version")
    .single();
  if (error) return { ok: false, message: `No se creó la versión: ${error.message}` };

  const { error: jobError } = await supabase.from("jobs").insert({
    type: "analyze_mesh",
    payload: toJson({ model_version_id: version.id, source_path: path, source_format: extension }),
    model_id: modelId,
    model_version_id: version.id,
    timeout_seconds: 600,
  });
  refresh(modelId);
  if (jobError) return { ok: false, message: `La versión quedó creada, pero no se encoló la conversión: ${jobError.message}`, id: version.id };
  return {
    ok: true,
    message: `${label} en la versión ${version.version}. Ya puedes ver el archivo; el 3MF aparece cuando el worker termine.`,
    id: version.id,
  };
}

export async function cancelJobAction(input: { modelId: string; jobId: string }): Promise<ActionResult> {
  await requireRole(labRoles);
  const parsed = z.object({ modelId: uuid, jobId: uuid }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Petición inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("jobs").update({ status: "canceled" }).eq("id", parsed.data.jobId).eq("status", "queued").select("id");
  if (error || !data?.length) return { ok: false, message: "Solo se cancela un trabajo que sigue en la cola." };
  refresh(parsed.data.modelId);
  return { ok: true, message: "Trabajo cancelado." };
}

/** «Plantillizar»: el manifiesto nuevo crea una versión nueva (las versiones no se editan). */
export async function saveManifestAction(input: { modelId: string; versionId: string; manifest: unknown; changeSummary: string }): Promise<ActionResult> {
  const user = await requireRole(labRoles);
  const ids = z.object({ modelId: uuid, versionId: uuid }).safeParse(input);
  if (!ids.success) return { ok: false, message: "Petición inválida." };
  const manifest = manifestSchema.safeParse(input.manifest);
  if (!manifest.success) {
    return {
      ok: false,
      message: "El manifiesto tiene errores.",
      errors: manifest.error.issues.map((issue) => `${issue.path.join(".") || "manifiesto"}: ${issue.message}`),
    };
  }
  const summary = z.string().trim().min(3).max(300).safeParse(input.changeSummary);
  const supabase = await createClient();
  const { data: base } = await supabase.from("model_versions").select("*").eq("id", ids.data.versionId).eq("model_id", ids.data.modelId).maybeSingle();
  if (!base) return { ok: false, message: "No encontré la versión base." };

  const { data: version, error } = await supabase
    .from("model_versions")
    .insert({
      model_id: ids.data.modelId,
      version: await nextVersionNumber(supabase, ids.data.modelId),
      parent_version_id: base.id,
      manifest: toJson(manifest.data),
      source_path: base.source_path,
      output_3mf_path: base.output_3mf_path,
      preview_glb_path: base.preview_glb_path,
      render_png_path: base.render_png_path,
      bbox_mm: base.bbox_mm,
      volume_mm3: base.volume_mm3,
      triangle_count: base.triangle_count,
      is_manifold: base.is_manifold,
      created_by: user.id,
      change_summary: summary.success ? summary.data : "Manifiesto actualizado (plantillizado).",
    })
    .select("id, version")
    .single();
  if (error) return { ok: false, message: `No se guardó la versión: ${error.message}` };
  refresh(ids.data.modelId);
  return { ok: true, message: `Manifiesto guardado como v${version.version}.`, id: version.id };
}
