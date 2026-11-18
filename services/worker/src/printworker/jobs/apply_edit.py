"""apply_edit: run §8.4 operations on a draft, validate after each one, write the draft outputs.

Payload (packages/shared applyEditPayloadSchema): {draft_id, model_version_id, params, filament_map,
operations}. Only draft_id is required; the rest falls back to the model_drafts row. The draft is
never accepted here: a person turns it into a version from the Lab.
"""

from __future__ import annotations

from typing import Any

from ..db import eq
from ..geometry import operations as ops
from ..geometry.mesh import Assembly, assign_slots
from ..geometry.thickness import thin_wall_warning
from ..geometry.validate import check_print_rules
from ..loop import JobContext, JobFailure
from ..manifest import Manifest, ParamError, parse_manifest
from ..slicing.estimate import estimate
from .common import (
    Filaments,
    analysis,
    apply_default_filaments,
    apply_filament_map,
    build_parametric,
    default_mesh_manifest,
    draft_prefix,
    get_draft,
    get_version,
    load_version_assembly,
    manifest_of,
    publish,
    require,
)

TRANSFORMS = ("scale", "rotate", "place_on_face")


def run(ctx: JobContext) -> dict[str, Any]:
    draft = get_draft(ctx, require(ctx.payload, "draft_id"))
    try:
        return _apply(ctx, draft)
    except ParamError as exc:
        _fail(ctx, draft, str(exc))
        raise JobFailure(str(exc)) from exc
    except JobFailure as exc:
        if not exc.retryable:
            _fail(ctx, draft, exc.message)
        raise


def _fail(ctx: JobContext, draft: dict[str, Any], message: str) -> None:
    ctx.db.update(
        "model_drafts",
        {"id": eq(draft["id"])},
        {"status": "failed", "warnings": [message], "job_id": ctx.id},
    )


class Editor:
    def __init__(self, ctx: JobContext, manifest: Manifest, filaments: Filaments) -> None:
        self.ctx = ctx
        self.manifest = manifest
        self.filaments = filaments
        self.warnings: list[str] = []
        self.scale = [1.0, 1.0, 1.0]

    # -- checks ---------------------------------------------------------------------------------

    def allowed(self, operations: list[dict[str, Any]]) -> None:
        for op in operations:
            name = str(op.get("op"))
            if not self.manifest.allows(name):
                raise ParamError(
                    f"Este modelo no permite la operación {name}. Permitidas: {', '.join(self.manifest.operations())}."
                )

    def validate(self, asm: Assembly, after: str) -> None:
        try:
            self.warnings += check_print_rules(asm, self.manifest, strict=True)
        except ParamError as exc:
            raise ParamError(f"Después de {after}: {exc}") from exc

    def filament(self, ref: str) -> dict[str, Any]:
        row = self.filaments.get(ref)
        if row is None:
            raise ParamError(
                f"El filamento «{ref}» no está en el catálogo. Elige uno de la lista de filamentos."
            )
        return row

    def min_letter(self) -> float | None:
        c = self.manifest.constraints.min_letter_height_mm
        zones = [z.min_letter_height_mm for z in self.manifest.text_zones]
        return c if c is not None else (min(zones) if zones else None)

    # -- operations -----------------------------------------------------------------------------

    def set_part_filament(self, asm: Assembly, op: dict[str, Any]) -> None:
        part = asm.part(str(op["part"]))
        row = self.filament(str(op["filament_id"]))
        part.filament_id, part.color = str(row["id"]), row["color_hex"]
        self.warnings += assign_slots(asm.parts)

    def transform(self, asm: Assembly, op: dict[str, Any]) -> Assembly:
        name = op["op"]
        if name == "scale":
            f = op.get("factor")
            sx, sy, sz = (
                (f, f, f) if f is not None else (op.get("x", 1), op.get("y", 1), op.get("z", 1))
            )
            self.scale = [self.scale[0] * sx, self.scale[1] * sy, self.scale[2] * sz]
            c = self.manifest.constraints
            if c.max_scale is not None and max(self.scale) > c.max_scale + 1e-9:
                raise ParamError(
                    f"Pediste {max(self.scale) * 100:g}%; la escala máxima para este modelo es {c.max_scale * 100:g}%."
                )
            if c.min_scale is not None and min(self.scale) < c.min_scale - 1e-9:
                raise ParamError(
                    f"Pediste {min(self.scale) * 100:g}%; la escala mínima para este modelo es {c.min_scale * 100:g}%."
                )
            out = ops.scale(asm, float(sx), float(sy), float(sz))
            if self.min_letter() and self.manifest.text_zones and min(self.scale) < 1:
                self.warnings.append(
                    "Al reducir, revisa que las letras sigan midiendo al menos el mínimo del modelo."
                )
            return out
        if name == "rotate":
            return ops.rotate(
                asm, float(op.get("x_deg", 0)), float(op.get("y_deg", 0)), float(op.get("z_deg", 0))
            )
        return ops.place_on_face(asm, str(op["face"]))

    def mesh_op(self, asm: Assembly, op: dict[str, Any]) -> Assembly:
        name = op["op"]
        c = self.manifest.constraints
        if name in TRANSFORMS:
            return self.transform(asm, op)
        if name == "set_part_filament":
            self.set_part_filament(asm, op)
            return asm
        if name == "set_text":
            zone = self.manifest.zone(str(op["zone"]))
            return ops.replace_text_part(
                asm,
                zone.part,
                str(op["text"]),
                min_letter_mm=zone.min_letter_height_mm,
                font=zone.font or "Archivo",
            )
        if name == "add_text":
            pos = op.get("position") or {}
            out = ops.add_text(
                asm,
                text=str(op["text"]),
                face=str(op["face"]),
                size_mm=float(op["size_mm"]),
                depth_mm=float(op.get("depth_mm", 1)),
                mode=str(op["mode"]),
                min_letter_mm=self.min_letter(),
                font=str(op.get("font") or "Archivo"),
                u=float(pos.get("u", 0.5)),
                v=float(pos.get("v", 0.5)),
            )
            self.warnings += (
                assign_slots(out.parts) if any(p.filament_id for p in out.parts) else []
            )
            return out
        if name == "add_hole":
            out, notes = ops.add_hole(
                asm,
                diameter_mm=float(op["diameter_mm"]),
                position=op["position"],
                purpose=str(op.get("purpose", "hang")),
                depth_mm=op.get("depth_mm"),
                tolerance_mm=self.hole_tolerance(),
                min_wall_mm=c.min_wall_mm,
            )
            self.warnings += notes
            return out
        if name == "repair":
            out, notes = ops.repair(asm)
            self.warnings += notes
            return out
        if name == "split_by_color":
            out, notes = ops.split_by_color(asm)
            self.warnings += notes
            return out
        if name == "set_color_layers":
            if self.manifest.color_mode != "by_height":
                raise ParamError("Este modelo se colorea por parte, no por altura.")
            layers = []
            for layer in sorted(op["layers"], key=lambda item: float(item["from_z_mm"])):
                row = self.filament(str(layer["filament_id"]))
                layers.append((float(layer["from_z_mm"]), str(row["id"]), str(row["color_hex"])))
            out = ops.color_layers(asm, layers)
            self.warnings += assign_slots(out.parts)
            return out
        raise ParamError(f"La operación «{name}» no existe.")

    def hole_tolerance(self) -> float:
        try:
            rows = self.ctx.db.select(
                "print_profiles", {"is_default": "is.true", "select": "process"}
            )
            return float(
                ((rows[0] if rows else {}).get("process") or {}).get("hole_tolerance_mm", 0.2)
            )
        except Exception:  # noqa: BLE001
            return 0.2

    # -- final checks ---------------------------------------------------------------------------

    def stock(self, asm: Assembly) -> None:
        grams = estimate(asm).slots
        for part in asm.parts:
            row = self.filaments.get(part.filament_id)
            usage = grams.get(part.slot)
            if not row or not usage:
                continue
            have = self.filaments.stock_g(str(row["id"]))
            if have < usage.total_g:
                self.warnings.append(
                    f"Quedan {have:.0f} g de {row['material'].upper()} {row['color_name']} y la pieza usa unos {usage.total_g:.0f} g."
                )


def _apply(ctx: JobContext, draft: dict[str, Any]) -> dict[str, Any]:
    payload = ctx.payload
    version = get_version(ctx, str(payload.get("model_version_id") or draft["base_version_id"]))
    filaments = Filaments(ctx)
    operations: list[dict[str, Any]] = list(
        payload.get("operations") or draft.get("operations") or []
    )
    params: dict[str, Any] = {**(draft.get("params") or {}), **(payload.get("params") or {})}
    manifest = manifest_of(version)
    editor: Editor
    ctx.progress(10, "Aplicando cambios")
    if manifest is not None and manifest.kind == "parametric":
        editor = Editor(ctx, manifest, filaments)
        editor.allowed(operations)
        for op in operations:
            if op["op"] == "set_params":
                params.update(op.get("params") or {})
            elif op["op"] == "set_text":
                zone = manifest.zone(str(op["zone"]))
                if not zone.param:
                    raise ParamError(
                        f"La zona «{zone.id}» no está ligada a un parámetro; plantilliza el modelo."
                    )
                params[zone.param] = op["text"]
        ctx.progress(25, f"Regenerando con {manifest.generator}")
        asm, params = build_parametric(ctx, manifest, params)
        apply_default_filaments(asm, manifest, filaments)
        editor.warnings += apply_filament_map(ctx, asm, payload.get("filament_map"), filaments)
        editor.validate(asm, "regenerar")
        for op in operations:
            if op["op"] == "set_part_filament":
                editor.set_part_filament(asm, op)
            elif op["op"] in TRANSFORMS:
                asm = editor.transform(asm, op)
                editor.validate(asm, op["op"])
            ctx.check()
    else:
        asm = load_version_assembly(ctx, version, manifest)
        manifest = manifest or parse_manifest(default_mesh_manifest(asm))
        editor = Editor(ctx, manifest, filaments)
        editor.allowed(operations)
        apply_default_filaments(asm, manifest, filaments)
        editor.warnings += apply_filament_map(ctx, asm, payload.get("filament_map"), filaments)
        for i, op in enumerate(operations):
            ctx.progress(15 + int(50 * i / max(1, len(operations))), f"Aplicando {op['op']}")
            asm = editor.mesh_op(asm, op)
            editor.validate(asm, op["op"])
    thin = thin_wall_warning(asm, manifest.constraints.min_wall_mm)
    if thin:
        editor.warnings.append(thin)
    editor.stock(asm)
    warnings = list(dict.fromkeys(editor.warnings))
    paths = publish(
        ctx, asm, draft_prefix(draft), title=(version.get("models") or {}).get("name", "")
    )
    info = analysis(asm)
    ctx.db.update(
        "model_drafts",
        {"id": eq(draft["id"])},
        {
            **paths,
            "bbox_mm": info["bbox_mm"],
            "is_manifold": info["is_manifold"],
            "warnings": warnings,
            "params": params,
            "status": "ready",
            "job_id": ctx.id,
        },
    )
    return {
        **info,
        **paths,
        "draft_id": draft["id"],
        "params": params,
        "parts": [
            {"id": p.id, "label": p.label, "slot": p.slot, "filament_id": p.filament_id}
            for p in asm.parts
        ],
        "filament_map": asm.filament_map(),
        "warnings": warnings,
    }
