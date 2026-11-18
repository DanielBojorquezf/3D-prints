"""slice: version or draft + profile + filament_map -> slice_results row, cached (spec §8.8)."""

from __future__ import annotations

import logging
from typing import Any

from ..db import eq
from ..geometry.io import load_own_3mf
from ..geometry.mesh import Assembly
from ..loop import JobContext, JobFailure
from ..slicing.estimate import EstimateProfile, estimate
from ..slicing.orca import SlicerError, slice_assembly
from ..slicing.profiles import ProfileSet
from ..slicing.result import SliceResult
from .common import (
    Filaments,
    apply_default_filaments,
    apply_filament_map,
    build_parametric,
    get_draft,
    get_version,
    load_version_assembly,
    manifest_of,
    one,
    params_hash,
    slice_cache_key,
)

log = logging.getLogger("worker.slice")


def get_profile(ctx: JobContext, profile_id: str | None) -> dict[str, Any]:
    query = {"id": eq(profile_id)} if profile_id else {"is_default": "is.true"}
    what = (
        f"el perfil de impresión {profile_id}"
        if profile_id
        else "un perfil de impresión por defecto"
    )
    return one(ctx.db.select("print_profiles", query), what)


def part_filaments(asm: Assembly) -> dict[str, str]:
    """{part: filament_id}, the filament_map shape the web hashes."""
    return {p.id: p.filament_id for p in asm.parts if p.filament_id}


def run_slicer(
    ctx: JobContext, asm: Assembly, materials: dict[int, str], density: float
) -> tuple[SliceResult, bytes | None]:
    profiles = ProfileSet.load(ctx.settings.profiles_dir)
    note = "OrcaSlicer no está instalado en este worker; se usó una estimación por volumen."
    if ctx.settings.orca_bin and profiles.exists():
        try:
            return slice_assembly(
                asm,
                orca_bin=ctx.settings.orca_bin,
                profiles=profiles,
                workdir=ctx.workdir / "orca",
                timeout=max(30.0, ctx.remaining_seconds() - 15),
                materials=materials,
            )
        except SlicerError as exc:
            log.warning(
                "orca failed; using estimate", extra={"job_id": ctx.id, "error": str(exc)[:500]}
            )
            note = f"OrcaSlicer falló y se usó una estimación: {str(exc)[:300]}"
    result = estimate(asm, EstimateProfile(density_g_cm3=density))
    result.warnings.append(note)
    return result, None


def slice_and_store(
    ctx: JobContext,
    asm: Assembly,
    *,
    model_version_id: str | None,
    draft_id: str | None,
    profile: dict[str, Any],
    params: dict[str, Any],
    storage_prefix: str,
    cache_key: str | None = None,
) -> dict[str, Any]:
    """Slice (or reuse the cached row) and upsert slice_results. Returns the job result."""
    fmap = part_filaments(asm)
    key = cache_key or slice_cache_key(
        model_version_id=None if draft_id else model_version_id,
        draft_id=draft_id,
        profile_id=str(profile["id"]),
        filament_map=fmap,
        params=params,
    )
    cached = ctx.db.select("slice_results", {"cache_key": eq(key)})
    # An estimate is only a placeholder: re-slice it once OrcaSlicer is available.
    if cached and (cached[0]["source"] != "estimate" or not ctx.settings.orca_bin):
        row = cached[0]
        return {
            "slice_result_id": row["id"],
            "cached": True,
            "source": row["source"],
            "total_grams": row["total_grams"],
            "print_seconds": row["print_seconds"],
        }

    filaments = Filaments(ctx)
    materials: dict[int, str] = {}
    density = 1.24
    for p in asm.parts:
        row = filaments.get(p.filament_id)
        if row:
            materials[p.slot] = row["material"]
            density = float(row["density_g_cm3"])
    ctx.progress(
        30, "Rebanando con OrcaSlicer" if ctx.settings.orca_bin else "Estimando por volumen"
    )
    result, gcode_3mf = run_slicer(ctx, asm, materials, density)
    for p in asm.parts:
        if p.slot in result.slots:
            result.slots[p.slot].filament_id = p.filament_id
    data = result.row()
    data["raw"] = {
        **data["raw"],
        "slicer_version": ctx.settings.orca_version or None,
        "profile_name": profile.get("name"),
        "slots": {str(p.slot): p.id for p in asm.parts},
    }
    if gcode_3mf:
        ctx.progress(85, "Guardando el G-code")
        data["raw"]["gcode_3mf_path"] = ctx.db.upload(
            ctx.settings.models_bucket,
            f"{storage_prefix}/slices/{key[:16]}.gcode.3mf",
            gcode_3mf,
            "model/3mf",
        )
    row = ctx.db.insert(
        "slice_results",
        {
            "model_version_id": model_version_id,
            "draft_id": draft_id,
            "profile_id": profile["id"],
            "filament_map": fmap,
            "params_hash": params_hash(params),
            "cache_key": key,
            **data,
        },
        on_conflict="cache_key",
    )
    return {"slice_result_id": row["id"], "cached": False, **result.summary()}


def run(ctx: JobContext) -> dict[str, Any]:
    payload = ctx.payload
    profile = get_profile(ctx, payload.get("profile_id"))
    draft_id = payload.get("draft_id")
    version_id = payload.get("model_version_id")
    params: dict[str, Any] = payload.get("params") or {}
    ctx.progress(5, "Preparando el modelo")
    if draft_id:
        draft = get_draft(ctx, str(draft_id))
        if not draft.get("output_3mf_path"):
            raise JobFailure(
                "El borrador todavía no tiene 3MF. Espera a que termine la edición y vuelve a rebanar."
            )
        asm = load_own_3mf(ctx.db.download(ctx.settings.models_bucket, draft["output_3mf_path"]))
        version_id = version_id or draft["base_version_id"]
        params = params or draft.get("params") or {}
        prefix = f"{draft['model_id']}/drafts/{draft_id}"
    elif version_id:
        version = get_version(ctx, str(version_id))
        manifest = manifest_of(version)
        if params and manifest and manifest.kind == "parametric":
            asm, _ = build_parametric(ctx, manifest, params)
            apply_default_filaments(asm, manifest, Filaments(ctx))
        else:
            asm = load_version_assembly(ctx, version, manifest)
            apply_default_filaments(asm, manifest, Filaments(ctx))
        prefix = f"{version['model_id']}/v{version['version']}"
    else:
        raise JobFailure("El payload necesita model_version_id o draft_id.")
    apply_filament_map(ctx, asm, payload.get("filament_map"))
    return slice_and_store(
        ctx,
        asm,
        model_version_id=str(version_id) if version_id else None,
        draft_id=str(draft_id) if draft_id else None,
        profile=profile,
        params=params,
        storage_prefix=prefix,
        cache_key=payload.get("cache_key"),
    )
