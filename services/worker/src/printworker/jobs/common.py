"""Helpers shared by job modules: rows, manifests, filaments and Storage outputs."""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from pathlib import PurePosixPath
from typing import Any

from ..db import eq
from ..generators import generate, manifest_for_slug
from ..geometry.io import MeshLoadError, load_model, load_own_3mf, write_3mf, write_glb
from ..geometry.mesh import Assembly, assign_slots
from ..geometry.render import render_png
from ..loop import JobContext, JobFailure
from ..manifest import Manifest, ParamError, parse_manifest, resolve_params

GLB = "model/gltf-binary"
PNG = "image/png"
TMF = "model/3mf"


def one(rows: list[dict[str, Any]], what: str) -> dict[str, Any]:
    if not rows:
        raise JobFailure(f"No encontré {what}. Revisa que el id del payload exista.")
    return rows[0]


def require(payload: dict[str, Any], key: str) -> str:
    value = payload.get(key)
    if not value:
        raise JobFailure(f"Al payload le falta «{key}».")
    return str(value)


def get_version(ctx: JobContext, version_id: str) -> dict[str, Any]:
    return one(
        ctx.db.select(
            "model_versions", {"id": eq(version_id), "select": "*,models(id,slug,name,source_type)"}
        ),
        f"la versión {version_id}",
    )


def get_draft(ctx: JobContext, draft_id: str) -> dict[str, Any]:
    return one(ctx.db.select("model_drafts", {"id": eq(draft_id)}), f"el borrador {draft_id}")


def version_prefix(version: dict[str, Any]) -> str:
    return f"{version['model_id']}/v{version['version']}"


def draft_prefix(draft: dict[str, Any]) -> str:
    return f"{draft['model_id']}/drafts/{draft['id']}"


def manifest_of(version: dict[str, Any]) -> Manifest | None:
    """The version's manifest, or the builtin default for a seeded parametric model without one."""
    data = version.get("manifest") or {}
    if data:
        try:
            return parse_manifest(data)
        except ValueError as exc:
            raise JobFailure(f"El manifiesto de la versión no es válido: {exc}") from exc
    slug = (version.get("models") or {}).get("slug", "")
    return manifest_for_slug(slug)


def default_mesh_manifest(asm: Assembly) -> dict[str, Any]:
    return {
        "schema": 1,
        "kind": "mesh",
        "units": "mm",
        "parts": [{"id": p.id, "label": p.label} for p in asm.parts],
        "color_mode": "per_part",
    }


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


class Filaments:
    """Filament catalog lookups: by id, and by «material-color» slugs used in manifests."""

    def __init__(self, ctx: JobContext) -> None:
        try:
            self.rows = ctx.db.select("filaments", {"archived_at": "is.null"})
        except Exception:  # noqa: BLE001 - catalog not migrated yet; colors fall back to defaults
            self.rows = []
        self.by_id = {str(r["id"]): r for r in self.rows}
        self.by_slug = {slugify(f"{r['material']}-{r['color_name']}"): r for r in self.rows}
        self._ctx = ctx

    def get(self, ref: str | None) -> dict[str, Any] | None:
        if not ref:
            return None
        return self.by_id.get(ref) or self.by_slug.get(slugify(ref))

    def stock_g(self, filament_id: str) -> float:
        try:
            spools = self._ctx.db.select(
                "spools",
                {"filament_id": eq(filament_id), "status": "neq.empty", "select": "remaining_g"},
            )
        except Exception:  # noqa: BLE001
            return 0.0
        return float(sum(float(s.get("remaining_g") or 0) for s in spools))


def apply_default_filaments(asm: Assembly, manifest: Manifest | None, filaments: Filaments) -> None:
    defaults = {p.id: p.default_filament for p in manifest.parts} if manifest else {}
    for part in asm.parts:
        row = filaments.get(part.filament_id or defaults.get(part.id))
        if row:
            part.filament_id = str(row["id"])
            part.color = row["color_hex"]


def apply_filament_map(
    ctx: JobContext, asm: Assembly, fmap: dict[str, Any] | None, filaments: Filaments | None = None
) -> list[str]:
    """Apply {part: {filament_id, slot?}} and refresh colors; one AMS slot per distinct filament
    unless the map pins slots. Returns warnings."""
    if not fmap:
        return []
    asm.apply_filament_map(fmap)
    apply_default_filaments(asm, None, filaments or Filaments(ctx))
    if any(isinstance(v, dict) and v.get("slot") for v in fmap.values()):
        return []
    return assign_slots(asm.parts)


def stable_stringify(value: Any) -> str:
    """Same text as stableStringify in apps/web/lib/lab/hash.ts, so both sides compute the same keys."""
    if isinstance(value, list | tuple):
        return "[" + ",".join(stable_stringify(v) for v in value) + "]"
    if isinstance(value, dict):
        return (
            "{"
            + ",".join(
                f"{json.dumps(str(k), ensure_ascii=False)}:{stable_stringify(value[k])}"
                for k in sorted(value)
            )
            + "}"
        )
    if isinstance(value, bool) or value is None:
        return json.dumps(value)
    if isinstance(value, float) and value.is_integer() and abs(value) < 1e21:
        return str(int(value))
    return json.dumps(value, ensure_ascii=False)


def sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def params_hash(params: dict[str, Any]) -> str:
    return sha256(stable_stringify(params))


def slice_cache_key(
    *,
    model_version_id: str | None,
    draft_id: str | None,
    profile_id: str,
    filament_map: dict[str, str],
    params: dict[str, Any],
) -> str:
    """sliceCacheKey from apps/web/lib/lab/hash.ts: version or draft + profile + filament_map + params hash."""
    return sha256(
        stable_stringify(
            {
                "v": model_version_id,
                "d": draft_id,
                "p": profile_id,
                "f": filament_map,
                "h": params_hash(params),
            }
        )
    )


def images_for(ctx: JobContext, manifest: Manifest, params: dict[str, Any]) -> dict[str, bytes]:
    out: dict[str, bytes] = {}
    for key, param in manifest.params.items():
        path = params.get(key)
        if param.type == "image" and path:
            # «bucket:ruta» or a path inside the models bucket.
            bucket, obj = (
                str(path).split(":", 1)
                if ":" in str(path)
                else (ctx.settings.models_bucket, str(path))
            )
            try:
                out[key] = ctx.db.download(bucket, obj)
            except Exception as exc:  # noqa: BLE001
                raise JobFailure(f"No pude descargar la imagen {path}: {exc}") from exc
    return out


def build_parametric(
    ctx: JobContext, manifest: Manifest, values: dict[str, Any], *, customer: bool = False
) -> tuple[Assembly, dict[str, Any]]:
    try:
        params = resolve_params(manifest, values, customer=customer)
        asm = generate(manifest, params, images_for(ctx, manifest, params))
    except ParamError as exc:
        raise JobFailure(str(exc)) from exc
    return asm, params


def load_version_assembly(
    ctx: JobContext, version: dict[str, Any], manifest: Manifest | None
) -> Assembly:
    """Geometry of a version: its 3MF output, else its uploaded source, else regenerate."""
    path = version.get("output_3mf_path")
    if path:
        return load_own_3mf(ctx.db.download(ctx.settings.models_bucket, path))
    source = version.get("source_path")
    if source and PurePosixPath(source).suffix.lower() in (".stl", ".obj", ".3mf", ".step", ".stp"):
        try:
            return load_model(ctx.db.download(ctx.settings.models_bucket, source), source)
        except MeshLoadError as exc:
            raise JobFailure(str(exc)) from exc
    if manifest and manifest.kind == "parametric":
        asm, _ = build_parametric(ctx, manifest, {})
        return asm
    raise JobFailure(
        "La versión no tiene archivo de origen ni 3MF. Sube el modelo o genera la plantilla primero."
    )


def publish(
    ctx: JobContext,
    asm: Assembly,
    prefix: str,
    *,
    title: str,
    render_size: int = 768,
    with_3mf: bool = True,
) -> dict[str, str]:
    """Upload model.3mf (unless with_3mf=False), preview.glb and render.png under prefix."""
    bucket = ctx.settings.models_bucket
    ctx.progress(70, "Generando vista previa")
    png = render_png(asm, render_size)
    ctx.progress(80, "Exportando 3MF y GLB" if with_3mf else "Exportando GLB")
    glb = write_glb(asm)
    paths: dict[str, str] = {}
    if with_3mf:
        tmf = write_3mf(asm, title=title, thumbnail_png=render_png(asm, 256, supersample=1))
        paths["output_3mf_path"] = ctx.db.upload(bucket, f"{prefix}/model.3mf", tmf, TMF)
    ctx.progress(90, "Subiendo archivos")
    paths["preview_glb_path"] = ctx.db.upload(bucket, f"{prefix}/preview.glb", glb, GLB)
    paths["render_png_path"] = ctx.db.upload(bucket, f"{prefix}/render.png", png, PNG)
    return paths


def analysis(asm: Assembly) -> dict[str, Any]:
    return {
        "bbox_mm": asm.bbox_json(),
        "volume_mm3": round(asm.volume(), 2),
        "triangle_count": asm.triangle_count(),
        "is_manifold": asm.is_manifold(),
    }


__all__ = [
    "Filaments",
    "analysis",
    "apply_default_filaments",
    "assign_slots",
    "build_parametric",
    "default_mesh_manifest",
    "draft_prefix",
    "get_draft",
    "get_version",
    "load_version_assembly",
    "manifest_of",
    "one",
    "params_hash",
    "publish",
    "require",
    "version_prefix",
]
