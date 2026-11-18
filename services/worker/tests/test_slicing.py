import json
import zipfile
from io import BytesIO
from pathlib import Path

import pytest

from printworker.geometry.io import load_model, read_3mf, write_3mf
from printworker.jobs.common import params_hash, slice_cache_key, stable_stringify
from printworker.slicing.estimate import estimate
from printworker.slicing.result import (
    build_result,
    parse_duration,
    parse_gcode,
    parse_slice_info,
    purge_lengths,
    tool_sequence,
)

FIX = Path(__file__).parent / "fixtures"
ORCA = FIX / "orca"


def test_slice_info_from_orca_2_5_1() -> None:
    info = parse_slice_info((ORCA / "slice_info.config").read_text("utf-8"))
    plate = info["plates"][0]
    assert plate["prediction"] == 2224
    assert plate["weight"] == pytest.approx(13.41)
    assert {k: v["used_g"] for k, v in plate["filaments"].items()} == {1: 12.26, 2: 1.16}


def test_gcode_sequence_and_purge_lengths() -> None:
    gcode = (ORCA / "plate_1_extract.gcode").read_text("utf-8")
    assert tool_sequence(gcode) == [0, 1, 0, 1, 0, 1, 0]
    flush, tower = purge_lengths(gcode)
    assert set(flush) == {0, 1} and set(tower) == {0, 1}
    assert all(v > 0 for v in [*flush.values(), *tower.values()])


def test_build_result_matches_the_full_gcode() -> None:
    expected = json.loads((ORCA / "expected.json").read_text("utf-8"))
    info = parse_slice_info((ORCA / "slice_info.config").read_text("utf-8"))
    result = build_result(
        info, parse_gcode((ORCA / "plate_1_extract.gcode").read_text("utf-8")), {}, {1: 1, 2: 2}
    )
    assert result.summary() == expected["full"]
    assert result.total_grams == pytest.approx(13.42)
    assert result.purge_grams == pytest.approx(2.14)
    assert result.color_changes == 6
    assert result.raw["purge_detail"] == "gcode_lengths"


def test_build_result_falls_back_to_gcode_comments() -> None:
    gcode = "; filament used [g] = 3.0, 1.0\n; filament used [mm] = 1000, 300\n; estimated printing time (normal mode) = 1h 2m 3s\n"
    result = build_result({"plates": []}, parse_gcode(gcode), {}, {1: 1, 2: 3})
    assert result.raw["detail"] == "gcode"
    assert result.print_seconds == 3723
    assert sorted(result.slots) == [1, 3]
    assert result.total_grams == pytest.approx(4.0)


@pytest.mark.parametrize(
    ("text", "seconds"), [("1h 2m 3s", 3723), ("2d 1h", 176400), ("45s", 45), ("", 0)]
)
def test_parse_duration(text: str, seconds: int) -> None:
    assert parse_duration(text) == seconds


def test_estimate_is_deterministic_and_reasonable() -> None:
    cube = load_model((FIX / "cubo_20mm.stl").read_bytes(), "cubo.stl")
    a, b = estimate(cube), estimate(cube)
    assert a.row() == b.row()
    assert a.source == "estimate"
    assert 3 < a.total_grams < 8  # 8 cm³ at 15 % infill with walls; Bambu Studio gives about 4 g
    assert a.color_changes == 0 and a.purge_grams == 0
    assert a.print_seconds > 600


def test_estimate_charges_purge_for_two_colors() -> None:
    asm = read_3mf((FIX / "dos_partes.3mf").read_bytes())
    result = estimate(asm)
    assert result.color_changes >= 1
    assert result.purge_grams > 0
    assert sorted(result.slots) == [1, 2]


def test_3mf_is_one_object_with_one_part_per_color() -> None:
    data = (FIX / "dos_partes.3mf").read_bytes()
    asm = read_3mf(data)
    assert [(p.label, p.slot) for p in asm.parts] == [("Base", 1), ("Texto", 2)]
    z = zipfile.ZipFile(BytesIO(data))
    model = z.read("3D/3dmodel.model").decode()
    assert model.count("<item ") == 1 and model.count("<component ") == 2
    settings = z.read("Metadata/model_settings.config").decode()
    assert settings.count("<object ") == 1 and settings.count('subtype="normal_part"') == 2
    again = read_3mf(write_3mf(asm, title="otra vez"))
    assert [(p.id, p.slot) for p in again.parts] == [(p.id, p.slot) for p in asm.parts]


def test_cache_key_matches_the_web() -> None:
    # Values computed with apps/web/lib/lab/hash.ts (stableStringify + SHA-256).
    params = {"nombre": "Sofía", "largo": 60, "grosor": 4.5, "aro": True}
    assert params_hash(params) == "1201d2f143969cb9ee8caaf83edfc41122514b419adf5efa661f00fadaf571e1"
    key = slice_cache_key(
        model_version_id="090f41d3-3a9c-4fa3-b61a-fd619be1e10c",
        draft_id=None,
        profile_id="a32900ed-c996-45ce-b695-f8272b7e8dd4",
        filament_map={"base": "f1", "texto": "f2"},
        params=params,
    )
    assert key == "ac2a52d480124877d9c996af5202c6e845d20a7e67fa9c3fb3222a0d5363715f"
    assert stable_stringify({"b": 60.0, "a": [None, False]}) == '{"a":[null,false],"b":60}'
