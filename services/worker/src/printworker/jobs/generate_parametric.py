"""generate_parametric: generator + params -> 3MF + GLB + PNG + manifest (spec §10)."""

from __future__ import annotations

from typing import Any

from ..db import eq
from ..geometry.validate import check_print_rules
from ..loop import JobContext, JobFailure
from ..manifest import ParamError
from .common import (
    Filaments,
    analysis,
    apply_default_filaments,
    build_parametric,
    get_version,
    manifest_of,
    params_hash,
    publish,
    require,
    version_prefix,
)


def run(ctx: JobContext) -> dict[str, Any]:
    version = get_version(ctx, require(ctx.payload, "model_version_id"))
    manifest = manifest_of(version)
    if manifest is None or manifest.kind != "parametric":
        raise JobFailure(
            "La versión no tiene un manifiesto paramétrico. Plantilliza el modelo o elige un generador."
        )
    ctx.progress(10, f"Generando con {manifest.generator}")
    asm, params = build_parametric(ctx, manifest, ctx.payload.get("params") or {})
    apply_default_filaments(asm, manifest, Filaments(ctx))
    try:
        warnings = check_print_rules(asm, manifest, strict=True)
    except ParamError as exc:
        raise JobFailure(str(exc)) from exc

    # Versions are immutable: the first generation fills the seeded version; later ones with other
    # params go to a side folder and do not touch the row.
    fills_version = not version.get("output_3mf_path") or bool(ctx.payload.get("overwrite"))
    prefix = (
        version_prefix(version)
        if fills_version
        else f"{version_prefix(version)}/generated/{params_hash(params)[:16]}"
    )
    paths = publish(ctx, asm, prefix, title=(version.get("models") or {}).get("name", ""))
    info = analysis(asm)
    if fills_version:
        update: dict[str, Any] = {**info, **paths}
        if not version.get("manifest"):
            update["manifest"] = manifest.to_json()
        if not version.get("source_path"):
            update["source_path"] = f"generator:{manifest.generator}"
        ctx.db.update("model_versions", {"id": eq(version["id"])}, update)
    result: dict[str, Any] = {
        **info,
        **paths,
        "params": params,
        "params_hash": params_hash(params),
        "filament_map": asm.filament_map(),
        "updated_version": fills_version,
        "warnings": warnings,
    }
    if ctx.payload.get("slice"):
        result["slice_job_id"] = ctx.enqueue(
            "slice",
            {
                "model_version_id": version["id"],
                "params": params,
                "filament_map": asm.filament_map(),
            },
            model_id=version["model_id"],
            model_version_id=version["id"],
        )
    return result
