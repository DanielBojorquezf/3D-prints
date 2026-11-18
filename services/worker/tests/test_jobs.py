import json
import tempfile
from pathlib import Path

import httpx
import pytest

from fakes import FakeDb, settings
from printworker.geometry.io import load_own_3mf
from printworker.jobs import HANDLERS, image_to_3d
from printworker.loop import JobContext, JobFailure, Worker

FIX = Path(__file__).parent / "fixtures"
MESH_MANIFEST = {
    "schema": 1,
    "kind": "mesh",
    "units": "mm",
    "parts": [{"id": "cuerpo", "label": "Cuerpo"}],
    "color_mode": "per_part",
    "constraints": {"min_letter_height_mm": 6},
}


@pytest.fixture
def db() -> FakeDb:
    db = FakeDb()
    db.add(
        "filaments",
        id="f-blanco",
        material="pla",
        color_name="Blanco",
        color_hex="#F4F4F2",
        density_g_cm3=1.24,
        cost_per_kg_cents=40000,
        archived_at=None,
    )
    db.add(
        "filaments",
        id="f-azul",
        material="pla",
        color_name="Azul",
        color_hex="#2443D6",
        density_g_cm3=1.24,
        cost_per_kg_cents=40000,
        archived_at=None,
    )
    db.add("spools", filament_id="f-blanco", remaining_g=900, status="active")
    db.add("print_profiles", id="p-default", name="P2S 0.20", is_default=True, process={})
    db.add("settings", key="pricing", value={"cost_overrun_review_pct": 15})
    return db


def run_job(db: FakeDb, job_type: str, payload: dict, **cols) -> dict:
    job = db.insert("jobs", {"type": job_type, "payload": payload, **cols})
    Worker(settings(), db, HANDLERS).run_once()
    return db.row("jobs", job["id"])


def mesh_version(db: FakeDb, stl: str, manifest: dict | None = None) -> dict:
    model = db.add("models", slug="cubo", name="Cubo", source_type="mesh_stl")
    path = f"{model['id']}/v1/source.stl"
    db.storage[("models", path)] = (FIX / stl).read_bytes()
    return db.add(
        "model_versions",
        model_id=model["id"],
        version=1,
        source_path=path,
        manifest=manifest or {},
        output_3mf_path=None,
    )


def parametric_version(db: FakeDb, slug: str = "llavero-nombre") -> dict:
    model = db.add("models", slug=slug, name="Llavero con nombre", source_type="parametric")
    return db.add(
        "model_versions",
        model_id=model["id"],
        version=1,
        source_path=None,
        manifest={},
        output_3mf_path=None,
    )


# -- analyze_mesh ------------------------------------------------------------------------------


def test_analyze_mesh_cube(db: FakeDb) -> None:
    v = mesh_version(db, "cubo_20mm.stl")
    job = run_job(db, "analyze_mesh", {"model_version_id": v["id"]})
    assert job["status"] == "done", job.get("error")
    row = db.row("model_versions", v["id"])
    assert row["bbox_mm"]["size"] == [20.0, 20.0, 20.0]
    assert row["volume_mm3"] == pytest.approx(8000, rel=1e-3)
    assert row["is_manifold"] is True and row["triangle_count"] == 12
    assert row["manifest"]["kind"] == "mesh"
    for key in ("output_3mf_path", "preview_glb_path", "render_png_path"):
        assert ("models", row[key]) in db.storage
    assert db.storage[("models", row["render_png_path"])][:8] == b"\x89PNG\r\n\x1a\n"
    assert db.storage[("models", row["preview_glb_path"])][:4] == b"glTF"


def test_analyze_mesh_reports_open_mesh(db: FakeDb) -> None:
    v = mesh_version(db, "caja_abierta.stl")
    job = run_job(db, "analyze_mesh", {"model_version_id": v["id"]})
    assert job["status"] == "done"
    assert db.row("model_versions", v["id"])["is_manifold"] is False
    assert any("no es manifold" in w for w in job["result"]["warnings"])


def test_analyze_mesh_warns_with_measurements_when_too_big(db: FakeDb) -> None:
    import trimesh

    big = trimesh.creation.box((300, 40, 20))
    v = mesh_version(db, "cubo_20mm.stl")
    db.storage[("models", v["source_path"])] = big.export(file_type="stl")
    job = run_job(db, "analyze_mesh", {"model_version_id": v["id"]})
    assert job["result"]["fits_build_volume"] is False
    assert (
        "El modelo mide 300.0 × 40.0 × 20.0 mm y no cabe en el volumen de la P2S (256 × 256 × 256 mm)."
        in " ".join(job["result"]["warnings"])
    )


def test_analyze_mesh_rejects_unknown_format(db: FakeDb) -> None:
    v = mesh_version(db, "cubo_20mm.stl")
    db.row("model_versions", v["id"])["source_path"] = "x/v1/modelo.blend"
    job = run_job(db, "analyze_mesh", {"model_version_id": v["id"]})
    assert job["status"] == "failed" and "STL, OBJ, 3MF o STEP" in job["error"]


# -- generate_parametric + slice --------------------------------------------------------------


def test_generate_parametric_fills_the_seeded_version_then_slices(db: FakeDb) -> None:
    v = parametric_version(db)
    job = run_job(db, "generate_parametric", {"model_version_id": v["id"], "slice": True})
    assert job["status"] == "done", job.get("error")
    row = db.row("model_versions", v["id"])
    assert row["manifest"]["generator"] == "printlab.llavero_nombre"
    assert row["is_manifold"] is True
    asm = load_own_3mf(db.storage[("models", row["output_3mf_path"])])
    assert [p.id for p in asm.parts] == ["base", "texto"]

    slice_job = db.row("jobs", job["result"]["slice_job_id"])
    Worker(settings(), db, HANDLERS).run_once()
    slice_job = db.row("jobs", slice_job["id"])
    assert slice_job["status"] == "done", slice_job.get("error")
    sr = db.row("slice_results", slice_job["result"]["slice_result_id"])
    assert sr["source"] == "estimate" and sr["total_grams"] > 1 and sr["color_changes"] >= 1
    assert sr["cache_key"] and sr["params_hash"]

    again = run_job(db, "slice", slice_job["payload"])
    assert again["result"]["cached"] is True
    assert again["result"]["slice_result_id"] == sr["id"]


def test_analyze_after_generate_keeps_the_3mf(db: FakeDb) -> None:
    v = parametric_version(db)
    gen = run_job(db, "generate_parametric", {"model_version_id": v["id"]})
    tmf = db.storage[("models", gen["result"]["output_3mf_path"])]
    job = run_job(
        db,
        "analyze_mesh",
        {"model_version_id": v["id"], "source_path": gen["result"]["output_3mf_path"]},
    )
    assert job["status"] == "done", job.get("error")
    assert db.storage[("models", gen["result"]["output_3mf_path"])] == tmf
    assert [p["id"] for p in job["result"]["parts"]] == ["base", "texto"]


def test_generate_parametric_keeps_versions_immutable(db: FakeDb) -> None:
    v = parametric_version(db)
    run_job(db, "generate_parametric", {"model_version_id": v["id"]})
    first = db.row("model_versions", v["id"])["output_3mf_path"]
    job = run_job(
        db, "generate_parametric", {"model_version_id": v["id"], "params": {"nombre": "Ana"}}
    )
    assert job["result"]["updated_version"] is False
    assert "/generated/" in job["result"]["output_3mf_path"]
    assert db.row("model_versions", v["id"])["output_3mf_path"] == first


def test_generate_parametric_validates_params(db: FakeDb) -> None:
    v = parametric_version(db)
    job = run_job(
        db, "generate_parametric", {"model_version_id": v["id"], "params": {"nombre": "Nombre123"}}
    )
    assert job["status"] == "failed" and "solo acepta" in job["error"]


# -- apply_edit --------------------------------------------------------------------------------


def draft_for(
    db: FakeDb, version: dict, operations: list[dict], params: dict | None = None
) -> dict:
    return db.add(
        "model_drafts",
        model_id=version["model_id"],
        base_version_id=version["id"],
        params=params or {},
        operations=operations,
        status="pending",
        warnings=[],
    )


def test_apply_edit_add_text_below_minimum_fails_the_draft(db: FakeDb) -> None:
    v = mesh_version(db, "cubo_20mm.stl", MESH_MANIFEST)
    d = draft_for(
        db,
        v,
        [
            {
                "op": "add_text",
                "text": "Hola",
                "face": "top",
                "size_mm": 4,
                "depth_mm": 1,
                "mode": "emboss",
            }
        ],
    )
    job = run_job(db, "apply_edit", {"draft_id": d["id"]})
    assert job["status"] == "failed"
    assert job["error"] == "El texto mide 4 mm de alto; el mínimo para este modelo es 6 mm."
    assert db.row("model_drafts", d["id"])["status"] == "failed"
    assert db.row("model_drafts", d["id"])["warnings"] == [job["error"]]


def test_apply_edit_mesh_operations(db: FakeDb) -> None:
    v = mesh_version(db, "cubo_20mm.stl", MESH_MANIFEST)
    ops = [
        {
            "op": "add_text",
            "text": "Ana",
            "face": "top",
            "size_mm": 6,
            "depth_mm": 1,
            "mode": "emboss",
        },
        {"op": "add_hole", "diameter_mm": 4, "position": "top_left", "purpose": "hang"},
        {"op": "set_part_filament", "part": "texto", "filament_id": "f-azul"},
        {"op": "rotate", "x_deg": 0, "y_deg": 0, "z_deg": 45},
        {"op": "scale", "factor": 1.5},
    ]
    d = draft_for(db, v, ops)
    job = run_job(db, "apply_edit", {"draft_id": d["id"]})
    assert job["status"] == "done", job.get("error")
    draft = db.row("model_drafts", d["id"])
    assert draft["status"] == "ready" and draft["is_manifold"] is True
    parts = {p["id"]: p for p in job["result"]["parts"]}
    assert set(parts) == {"cuerpo", "texto"}
    assert parts["texto"]["filament_id"] == "f-azul"
    assert parts["texto"]["slot"] != parts["cuerpo"]["slot"]
    assert max(draft["bbox_mm"]["size"]) > 30  # scaled 1.5x and rotated
    assert draft["bbox_mm"]["min"][2] == pytest.approx(0, abs=1e-6)


def test_apply_edit_scale_that_does_not_fit_fails(db: FakeDb) -> None:
    v = mesh_version(db, "cubo_20mm.stl", MESH_MANIFEST)
    d = draft_for(db, v, [{"op": "scale", "factor": 10}, {"op": "scale", "factor": 1.5}])
    job = run_job(db, "apply_edit", {"draft_id": d["id"]})
    assert job["status"] == "failed"
    assert "Después de scale: El modelo mide 300.0 × 300.0 × 300.0 mm y no cabe" in job["error"]


def test_apply_edit_repair_and_split(db: FakeDb) -> None:
    v = mesh_version(db, "caja_abierta.stl", {**MESH_MANIFEST, "constraints": {}})
    d = draft_for(db, v, [{"op": "repair"}])
    job = run_job(db, "apply_edit", {"draft_id": d["id"]})
    assert job["status"] == "done", job.get("error")
    assert db.row("model_drafts", d["id"])["is_manifold"] is True

    v2 = mesh_version(db, "dos_cuerpos.stl", {**MESH_MANIFEST, "constraints": {}})
    d2 = draft_for(db, v2, [{"op": "split_by_color"}])
    job2 = run_job(db, "apply_edit", {"draft_id": d2["id"]})
    assert [p["id"] for p in job2["result"]["parts"]] == ["cuerpo_1", "cuerpo_2"]


def test_apply_edit_color_layers_by_height(db: FakeDb) -> None:
    manifest = {
        **MESH_MANIFEST,
        "color_mode": "by_height",
        "constraints": {},
        "color_layers": [{"from_z_mm": 0, "filament": "pla-blanco"}],
    }
    v = mesh_version(db, "cubo_20mm.stl", manifest)
    layers = [
        {"from_z_mm": 0, "filament_id": "f-blanco"},
        {"from_z_mm": 12, "filament_id": "f-azul"},
    ]
    d = draft_for(db, v, [{"op": "set_color_layers", "layers": layers}])
    job = run_job(db, "apply_edit", {"draft_id": d["id"]})
    assert job["status"] == "done", job.get("error")
    assert [(p["id"], p["filament_id"]) for p in job["result"]["parts"]] == [
        ("capa_1", "f-blanco"),
        ("capa_2", "f-azul"),
    ]


def test_apply_edit_parametric_set_text(db: FakeDb) -> None:
    v = parametric_version(db)
    d = draft_for(
        db,
        v,
        [
            {"op": "set_text", "zone": "nombre", "text": "Sofía"},
            {"op": "set_part_filament", "part": "texto", "filament_id": "f-azul"},
        ],
    )
    job = run_job(db, "apply_edit", {"draft_id": d["id"]})
    assert job["status"] == "done", job.get("error")
    assert job["result"]["params"]["nombre"] == "Sofía"
    assert db.row("model_drafts", d["id"])["status"] == "ready"


def test_apply_edit_rejects_mesh_only_operations_on_parametric(db: FakeDb) -> None:
    v = parametric_version(db)
    d = draft_for(db, v, [{"op": "repair"}])
    job = run_job(db, "apply_edit", {"draft_id": d["id"]})
    assert job["status"] == "failed" and "no permite la operación repair" in job["error"]


# -- render ------------------------------------------------------------------------------------


def test_render_custom_angle_keeps_the_default_png(db: FakeDb) -> None:
    v = mesh_version(db, "cubo_20mm.stl")
    run_job(db, "analyze_mesh", {"model_version_id": v["id"]})
    before = db.row("model_versions", v["id"])["render_png_path"]
    job = run_job(
        db, "render", {"model_version_id": v["id"], "azimuth": 90, "elevation": 10, "size": 256}
    )
    assert job["status"] == "done"
    assert job["result"]["render_png_path"].endswith("render_90_10.png")
    assert db.row("model_versions", v["id"])["render_png_path"] == before


# -- order_finalize ----------------------------------------------------------------------------


def test_order_finalize_flags_review_when_cost_overruns(db: FakeDb) -> None:
    # Without post-processing minutes the fixed labor cost does not dilute the overrun.
    db.tables["settings"][0]["value"] = {"cost_overrun_review_pct": 15, "default_post_minutes": 0}
    v = parametric_version(db)
    ref = db.add(
        "slice_results", total_grams=1.0, print_seconds=300, source="manual", cache_key="ref"
    )
    variant = db.add(
        "variants",
        model_version_id=v["id"],
        slice_result_id=ref["id"],
        default_params={},
        name="Llavero",
    )
    order = db.add("orders", review_reason=None, needs_review=False)
    item = db.add(
        "order_items",
        order_id=order["id"],
        variant_id=variant["id"],
        product_name="Llavero con nombre",
        params={"nombre": "Mariana"},
        model_version_id=None,
    )
    job = run_job(db, "order_finalize", {"order_item_id": item["id"]})
    assert job["status"] == "done", job.get("error")
    r = job["result"]
    assert r["needs_review"] is True
    assert r["overrun_pct"] > 15 and r["threshold_pct"] == 15
    row = db.row("order_items", item["id"])
    assert (
        row["final_3mf_path"].endswith("/final.3mf")
        and row["slice_result_id"] == r["slice_result_id"]
    )
    assert db.row("orders", order["id"])["needs_review"] is True
    assert "umbral 15 %" in db.row("orders", order["id"])["review_reason"]
    assert db.tables["order_item_costs"][0]["source"] == "final"
    assert r["params"]["nombre"] == "Mariana"


def test_order_finalize_within_threshold_does_not_flag(db: FakeDb) -> None:
    v = parametric_version(db)
    order = db.add("orders", review_reason=None, needs_review=False)
    variant = db.add(
        "variants",
        model_version_id=v["id"],
        slice_result_id=None,
        default_params={},
        name="Llavero",
    )
    item = db.add(
        "order_items",
        order_id=order["id"],
        variant_id=variant["id"],
        product_name="Llavero",
        params={"nombre": "Ana"},
        model_version_id=None,
    )
    first = run_job(db, "order_finalize", {"order_item_id": item["id"]})
    variant["slice_result_id"] = first["result"]["slice_result_id"]
    order.update(needs_review=False, review_reason=None)
    second = run_job(db, "order_finalize", {"order_item_id": item["id"]})
    assert second["result"]["overrun_pct"] == 0 and second["result"]["needs_review"] is False
    assert db.row("orders", order["id"])["needs_review"] is False


# -- image_to_3d -------------------------------------------------------------------------------


def ctx_for(db: FakeDb, payload: dict) -> JobContext:
    job = db.insert("jobs", {"type": "image_to_3d", "payload": payload, "timeout_seconds": 120})
    return JobContext(job, db, settings(), Path(tempfile.mkdtemp()))


def test_image_to_3d_without_keys_fails_clearly(db: FakeDb) -> None:
    with pytest.raises(JobFailure) as err:
        image_to_3d.run(ctx_for(db, {"image_path": "fotos/x.png"}), env={})
    assert err.value.retryable is False
    assert "MESHY_API_KEY o TRIPO_API_KEY" in err.value.message


def test_image_to_3d_with_meshy(db: FakeDb, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(image_to_3d, "POLL_SECONDS", 0)
    db.storage[("models", "fotos/gato.png")] = b"\x89PNG\r\n\x1a\n" + b"0" * 64
    stl = (FIX / "cubo_20mm.stl").read_bytes()
    calls = {"get": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "assets.example":
            assert "Authorization" not in request.headers
            return httpx.Response(200, content=stl)
        assert request.headers["Authorization"] == "Bearer k"
        if request.method == "POST":
            body = json.loads(request.content)
            assert body["image_url"].startswith("data:image/png;base64,") and body[
                "target_formats"
            ] == ["stl"]
            return httpx.Response(202, json={"result": "task-1"})
        if request.url.path.endswith("/task-1"):
            calls["get"] += 1
            if calls["get"] == 1:
                return httpx.Response(200, json={"status": "IN_PROGRESS", "progress": 50})
            return httpx.Response(
                200,
                json={
                    "status": "SUCCEEDED",
                    "model_urls": {"stl": "https://assets.example/model.stl"},
                },
            )
        raise AssertionError(f"unexpected request {request.url}")

    http = httpx.Client(transport=httpx.MockTransport(handler))
    ctx = ctx_for(
        db, {"image_path": "fotos/gato.png", "name": "Gato feliz", "target_height_mm": 40}
    )
    result = image_to_3d.run(ctx, env={"MESHY_API_KEY": "k"}, http=http)
    model = db.row("models", result["model_id"])
    assert model["source_type"] == "ai_generated" and model["license"] == "own"
    assert result["size_mm"] == [40.0, 40.0, 40.0]
    assert db.row("model_versions", result["model_version_id"])["version"] == 1
    analyze = db.row("jobs", result["analyze_job_id"])
    assert (
        analyze["type"] == "analyze_mesh"
        and analyze["payload"]["model_version_id"] == result["model_version_id"]
    )


def test_image_to_3d_bad_key_is_not_retried(db: FakeDb) -> None:
    db.storage[("models", "fotos/gato.png")] = b"\x89PNG\r\n\x1a\n"
    http = httpx.Client(
        transport=httpx.MockTransport(lambda r: httpx.Response(401, json={"message": "bad"}))
    )
    with pytest.raises(JobFailure) as err:
        image_to_3d.run(
            ctx_for(db, {"image_path": "fotos/gato.png"}), env={"TRIPO_API_KEY": "x"}, http=http
        )
    assert err.value.retryable is False and "Tripo rechazó la llave" in err.value.message
