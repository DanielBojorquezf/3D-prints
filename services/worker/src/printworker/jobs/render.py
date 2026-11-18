"""render: re-render the PNG of a version or draft, optionally from another camera angle."""

from __future__ import annotations

from typing import Any

from ..db import eq
from ..geometry.io import load_own_3mf
from ..geometry.render import render_png
from ..loop import JobContext, JobFailure
from .common import (
    PNG,
    draft_prefix,
    get_draft,
    get_version,
    load_version_assembly,
    manifest_of,
    version_prefix,
)


def run(ctx: JobContext) -> dict[str, Any]:
    p = ctx.payload
    size = int(p.get("size") or 768)
    if not 128 <= size <= 2048:
        raise JobFailure(f"El tamaño del render es {size} px; usa entre 128 y 2048.")
    azimuth = float(p.get("azimuth", -30))
    elevation = float(p.get("elevation", 28))
    custom = "azimuth" in p or "elevation" in p
    ctx.progress(10, "Cargando el modelo")
    if p.get("draft_id"):
        row = get_draft(ctx, str(p["draft_id"]))
        if not row.get("output_3mf_path"):
            raise JobFailure("El borrador todavía no tiene 3MF. Espera a que termine apply_edit.")
        asm = load_own_3mf(ctx.db.download(ctx.settings.models_bucket, row["output_3mf_path"]))
        table, prefix = "model_drafts", draft_prefix(row)
    elif p.get("model_version_id"):
        row = get_version(ctx, str(p["model_version_id"]))
        asm = load_version_assembly(ctx, row, manifest_of(row))
        table, prefix = "model_versions", version_prefix(row)
    else:
        raise JobFailure("El payload necesita model_version_id o draft_id.")
    ctx.progress(40, "Renderizando")
    png = render_png(asm, size, azimuth=azimuth, elevation=elevation)
    name = f"render_{azimuth:g}_{elevation:g}.png" if custom else "render.png"
    path = ctx.db.upload(ctx.settings.models_bucket, f"{prefix}/{name}", png, PNG)
    if not custom:
        ctx.db.update(table, {"id": eq(row["id"])}, {"render_png_path": path})
    return {"render_png_path": path, "size": size, "azimuth": azimuth, "elevation": elevation}
