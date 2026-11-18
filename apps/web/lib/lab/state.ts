import "server-only";

import { defaultParams, parseStoredManifest, type Manifest, type ParamValue } from "@impresiones/shared";

import { defaultProfile, loadFilaments } from "@/lib/lab/data";
import { resolveFilament, type LabFilament } from "@/lib/lab/filaments";
import { parseGramsBySlot } from "@/lib/lab/slice";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type BBox = { x: number; y: number; z: number };

export function parseBBox(value: unknown): BBox | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const item = record[key];
      if (typeof item === "number" && Number.isFinite(item)) return item;
    }
    return null;
  };
  const x = pick("x", "x_mm", "size_x");
  const y = pick("y", "y_mm", "size_y");
  const z = pick("z", "z_mm", "size_z");
  if (x !== null && y !== null && z !== null) return { x, y, z };
  const size = record.size;
  if (Array.isArray(size) && size.length === 3 && size.every((n) => typeof n === "number")) {
    return { x: size[0] as number, y: size[1] as number, z: size[2] as number };
  }
  return null;
}

/** Mallas sin plantillizar: un manifiesto mínimo para poder escalar, reparar o separar en partes. */
export function fallbackMeshManifest(): Manifest {
  return {
    schema: 1,
    kind: "mesh",
    units: "mm",
    parts: [{ id: "cuerpo", label: "Cuerpo" }],
    color_mode: "per_part",
    params: {},
    text_zones: [],
    allowed_operations: ["scale", "rotate", "place_on_face", "repair", "split_by_color", "set_part_filament"],
    constraints: { max_colors: 4, min_wall_mm: 1.2, fits_build_volume: true },
  };
}

export type ModelState = Awaited<ReturnType<typeof loadModelState>>;

/** Todo lo que el visor, el panel de costo, el formulario y la IA necesitan de una versión. */
export async function loadModelState(supabase: Client, modelId: string, versionId?: string | null) {
  const { data: model } = await supabase
    .from("models")
    .select(
      "id, name, slug, source_type, license, license_name, license_cost_cents, has_third_party_ip, model_versions ( id, version, manifest, source_path, output_3mf_path, preview_glb_path, render_png_path, bbox_mm, volume_mm3, triangle_count, is_manifold, change_summary, created_at, parent_version_id )",
    )
    .eq("id", modelId)
    .maybeSingle();
  if (!model) return null;

  const versions = [...model.model_versions].sort((a, b) => b.version - a.version);
  const version = versions.find((item) => item.id === versionId) ?? versions[0];
  if (!version) return null;

  const parsed = parseStoredManifest(version.manifest);
  const templated = parsed.manifest !== null;
  const manifest = parsed.manifest ?? (model.source_type === "parametric" ? null : fallbackMeshManifest());

  const [filaments, profile, { data: slices }] = await Promise.all([
    loadFilaments(supabase),
    defaultProfile(supabase),
    supabase
      .from("slice_results")
      .select("id, profile_id, filament_map, params_hash, grams_by_slot, model_grams, purge_grams, total_grams, print_seconds, plates, color_changes, source, raw, created_at, draft_id")
      .eq("model_version_id", version.id)
      .is("draft_id", null)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const params: Record<string, ParamValue> = manifest ? defaultParams(manifest) : {};
  const filamentMap: Record<string, string> = {};
  for (const part of manifest?.parts ?? []) {
    const filament = resolveFilament(part.default_filament, filaments);
    if (filament) filamentMap[part.id] = filament.id;
  }

  const slice = slices?.[0] ?? null;
  return {
    model,
    versions,
    version,
    manifest,
    templated,
    manifestError: parsed.error,
    params,
    filamentMap,
    filaments,
    profile,
    slice: slice ? { ...slice, slots: parseGramsBySlot(slice.grams_by_slot) } : null,
    bbox: parseBBox(version.bbox_mm),
  };
}

/** Contexto compacto para la IA. El texto de clientes va como dato dentro del JSON. */
export function stateForAi(state: NonNullable<ModelState>, extra: { params: Record<string, ParamValue>; filamentMap: Record<string, string> }) {
  const filamentName = (id: string) => state.filaments.find((filament: LabFilament) => filament.id === id)?.name ?? id;
  return {
    model: { name: state.model.name, source_type: state.model.source_type, version: state.version.version },
    manifest: state.manifest,
    params: extra.params,
    filament_map: Object.fromEntries(Object.entries(extra.filamentMap).map(([part, id]) => [part, { filament_id: id, name: filamentName(id) }])),
    bbox_mm: state.bbox,
    is_manifold: state.version.is_manifold,
    profile: state.profile ? { id: state.profile.id, name: state.profile.name } : null,
    last_slice: state.slice
      ? {
          total_g: Number(state.slice.total_grams),
          purge_g: Number(state.slice.purge_grams),
          print_minutes: Math.round(state.slice.print_seconds / 60),
          slots: state.slice.slots,
        }
      : null,
  };
}
