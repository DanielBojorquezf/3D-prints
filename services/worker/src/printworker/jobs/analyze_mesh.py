"""analyze_mesh: bbox, volume, triangles, manifold, 256³ fit, thin walls; GLB + PNG (spec §8.1)."""

from __future__ import annotations

from pathlib import PurePosixPath
from typing import Any

from ..db import eq
from ..geometry.io import MeshLoadError, load_model
from ..geometry.thickness import thin_wall_warning
from ..geometry.validate import check_print_rules
from ..loop import JobContext, JobFailure
from .common import (
    Filaments,
    analysis,
    apply_default_filaments,
    default_mesh_manifest,
    get_version,
    manifest_of,
    publish,
    require,
    version_prefix,
)


def run(ctx: JobContext) -> dict[str, Any]:
    version = get_version(ctx, require(ctx.payload, "model_version_id"))
    source = (
        ctx.payload.get("source_path")
        or version.get("source_path")
        or version.get("output_3mf_path")
    )
    if not source or PurePosixPath(source).suffix.lower() not in (
        ".stl",
        ".obj",
        ".3mf",
        ".step",
        ".stp",
    ):
        raise JobFailure(
            "La versión no tiene un archivo STL, OBJ, 3MF o STEP en source_path. Súbelo primero."
        )
    ctx.progress(5, "Descargando el archivo")
    try:
        data = ctx.db.download(ctx.settings.models_bucket, source)
    except Exception as exc:  # noqa: BLE001
        raise JobFailure(f"No pude descargar {source} de Storage: {exc}", retryable=True) from exc
    ctx.progress(20, "Leyendo la malla")
    try:
        asm = load_model(data, source)
    except MeshLoadError as exc:
        raise JobFailure(str(exc)) from exc
    manifest = manifest_of(version)
    ctx.progress(40, "Analizando")
    warnings = check_print_rules(asm, manifest, strict=False)
    min_wall = manifest.constraints.min_wall_mm if manifest else 1.2
    thin = thin_wall_warning(asm, min_wall)
    if thin:
        warnings.append(thin)
    filaments = Filaments(ctx)
    apply_default_filaments(asm, manifest, filaments)
    info = analysis(asm)
    # A version's 3MF is immutable once written (by the generator or an earlier analysis).
    paths = publish(
        ctx,
        asm,
        version_prefix(version),
        title=(version.get("models") or {}).get("name", ""),
        with_3mf=not version.get("output_3mf_path"),
    )
    update: dict[str, Any] = {**info, **paths}
    # El alta deja `{}` hasta que este job conoce las partes. Un dict vacío no es un manifiesto.
    raw_manifest = version.get("manifest")
    if (not isinstance(raw_manifest, dict) or not raw_manifest) and (version.get("models") or {}).get("source_type") != "parametric":
        update["manifest"] = default_mesh_manifest(asm)
    ctx.db.update("model_versions", {"id": eq(version["id"])}, update)
    return {
        **info,
        **paths,
        "fits_build_volume": asm.fits(),
        "parts": [
            {"id": p.id, "label": p.label, "triangles": int(len(p.faces))} for p in asm.parts
        ],
        "warnings": warnings,
    }
