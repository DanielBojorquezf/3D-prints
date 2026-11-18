"""order_finalize: final 3MF with the customer's params, real slice, compare with the reference (spec §9.3).

The customer never pays more than quoted; if the real cost beats the reference by more than
settings.pricing.cost_overrun_review_pct, the order is flagged for internal review. The order status
is not touched here (only transition_order changes it).
"""

from __future__ import annotations

from typing import Any

from ..db import eq
from ..geometry.io import write_3mf
from ..geometry.render import render_png
from ..geometry.validate import check_print_rules
from ..loop import JobContext, JobFailure
from ..manifest import ParamError
from .common import (
    TMF,
    Filaments,
    apply_default_filaments,
    apply_filament_map,
    build_parametric,
    get_version,
    load_version_assembly,
    manifest_of,
    one,
    require,
)
from .slice import get_profile, slice_and_store

DEFAULT_PRICING = {
    "waste_pct": 8,
    "machine_rate_cents_per_hour": 1000,
    "default_post_minutes": 5,
    "labor_rate_cents_per_min": 300,
    "cost_overrun_review_pct": 15,
    "default_filament_cost_per_kg_cents": 40000,
}


def unit_cost_cents(
    total_grams: float, print_seconds: float, pricing: dict[str, Any], cost_per_g: float
) -> int:
    """Same formula as public.estimate_unit_cost, so reference and final costs compare like for like."""
    p = {**DEFAULT_PRICING, **pricing}
    return round(
        total_grams * cost_per_g * (1 + float(p["waste_pct"]) / 100)
        + (print_seconds / 3600) * float(p["machine_rate_cents_per_hour"])
        + float(p["default_post_minutes"]) * float(p["labor_rate_cents_per_min"])
    )


def _pricing(ctx: JobContext) -> dict[str, Any]:
    rows = ctx.db.select("settings", {"key": eq("pricing"), "select": "value"})
    return {**DEFAULT_PRICING, **((rows[0]["value"] if rows else None) or {})}


def _cost_per_g(filaments: Filaments, pricing: dict[str, Any]) -> float:
    costs = [float(r["cost_per_kg_cents"]) for r in filaments.rows if r.get("cost_per_kg_cents")]
    per_kg = (
        sum(costs) / len(costs) if costs else float(pricing["default_filament_cost_per_kg_cents"])
    )
    return per_kg / 1000


def run(ctx: JobContext) -> dict[str, Any]:
    item_id = require(ctx.payload, "order_item_id")
    item = one(
        ctx.db.select(
            "order_items",
            {
                "id": eq(item_id),
                "select": "*,variants(id,model_version_id,slice_result_id,default_params,name)",
            },
        ),
        f"el artículo de pedido {item_id}",
    )
    variant = item.get("variants") or {}
    version_id = item.get("model_version_id") or variant.get("model_version_id")
    if not version_id:
        raise JobFailure(
            "El artículo no está ligado a una versión de modelo; no hay nada que imprimir en el Lab."
        )
    version = get_version(ctx, str(version_id))
    manifest = manifest_of(version)
    filaments = Filaments(ctx)
    ctx.progress(10, "Generando el modelo final")

    raw_params: dict[str, Any] = {
        **(variant.get("default_params") or {}),
        **(item.get("params") or {}),
    }
    notes: list[str] = []
    if manifest is not None and manifest.kind == "parametric":
        known = {k: v for k, v in raw_params.items() if k in manifest.params}
        asm, params = build_parametric(ctx, manifest, known)
    else:
        asm, params = load_version_assembly(ctx, version, manifest), {}
    apply_default_filaments(asm, manifest, filaments)
    if isinstance(raw_params.get("filament_map"), dict):
        notes += apply_filament_map(ctx, asm, raw_params["filament_map"], filaments)
    elif raw_params.get("colorName"):
        # Single-color choice from the store: it paints the main part.
        match = [
            r
            for r in filaments.rows
            if str(r["color_name"]).lower() == str(raw_params["colorName"]).lower()
        ]
        if match:
            asm.parts[0].filament_id, asm.parts[0].color = (
                str(match[0]["id"]),
                match[0]["color_hex"],
            )
        else:
            notes.append(
                f"El color «{raw_params['colorName']}» no está en el catálogo; se usó el de la plantilla."
            )
    try:
        notes += check_print_rules(asm, manifest, strict=True)
    except ParamError as exc:
        raise JobFailure(f"El modelo final no es imprimible: {exc}") from exc

    prefix = f"orders/{item['order_id']}/{item_id}"
    tmf = write_3mf(
        asm, title=item.get("product_name") or "", thumbnail_png=render_png(asm, 256, supersample=1)
    )
    final_path = ctx.db.upload(ctx.settings.models_bucket, f"{prefix}/final.3mf", tmf, TMF)

    ctx.progress(30, "Rebanando el modelo final")
    sliced = slice_and_store(
        ctx,
        asm,
        model_version_id=str(version_id),
        draft_id=None,
        profile=get_profile(ctx, ctx.payload.get("profile_id")),
        params=params,
        storage_prefix=prefix,
    )
    final_row = one(
        ctx.db.select("slice_results", {"id": eq(sliced["slice_result_id"])}), "el rebanado final"
    )

    pricing = _pricing(ctx)
    cost_per_g = _cost_per_g(filaments, pricing)
    final_cost = unit_cost_cents(
        float(final_row["total_grams"]), float(final_row["print_seconds"]), pricing, cost_per_g
    )
    threshold = float(pricing["cost_overrun_review_pct"])
    reference_cost: int | None = None
    overrun_pct: float | None = None
    review_reason: str | None = None
    ref_id = variant.get("slice_result_id")
    if ref_id:
        ref = one(ctx.db.select("slice_results", {"id": eq(ref_id)}), "el rebanado de referencia")
        reference_cost = unit_cost_cents(
            float(ref["total_grams"]), float(ref["print_seconds"]), pricing, cost_per_g
        )
        overrun_pct = (
            round((final_cost - reference_cost) / reference_cost * 100, 1)
            if reference_cost
            else None
        )
        if overrun_pct is not None and overrun_pct > threshold:
            review_reason = (
                f"«{item.get('product_name')}» cuesta ${final_cost / 100:,.2f} por pieza con los datos del cliente; "
                f"la referencia es ${reference_cost / 100:,.2f} ({overrun_pct:+.1f} %, umbral {threshold:g} %). "
                "No se le cobra más al cliente; revisa el margen."
            )
    else:
        review_reason = (
            f"«{item.get('product_name')}» no tiene rebanado de referencia en su variante; "
            f"el costo real es ${final_cost / 100:,.2f} por pieza. Rebana la variante para comparar."
        )

    ctx.progress(90, "Guardando el resultado")
    ctx.db.update(
        "order_items",
        {"id": eq(item_id)},
        {
            "final_3mf_path": final_path,
            "slice_result_id": final_row["id"],
            "model_version_id": str(version_id),
        },
    )
    ctx.db.insert(
        "order_item_costs",
        {"order_item_id": item_id, "unit_cost_cents": final_cost, "source": "final"},
        on_conflict="order_item_id",
    )
    if review_reason:
        order = one(
            ctx.db.select("orders", {"id": eq(item["order_id"]), "select": "id,review_reason"}),
            "el pedido",
        )
        reason = " ".join(x for x in (order.get("review_reason") or "", review_reason) if x).strip()
        ctx.db.update(
            "orders", {"id": eq(item["order_id"])}, {"needs_review": True, "review_reason": reason}
        )
    return {
        "order_item_id": item_id,
        "final_3mf_path": final_path,
        "slice_result_id": final_row["id"],
        "source": final_row["source"],
        "total_grams": final_row["total_grams"],
        "print_seconds": final_row["print_seconds"],
        "final_unit_cost_cents": final_cost,
        "reference_unit_cost_cents": reference_cost,
        "overrun_pct": overrun_pct,
        "threshold_pct": threshold,
        "needs_review": bool(review_reason),
        "review_reason": review_reason,
        "params": params,
        "warnings": list(dict.fromkeys(notes + list(sliced.get("warnings") or []))),
    }
