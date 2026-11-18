import json
from pathlib import Path

import pytest

from printworker.manifest import (
    ParamError,
    is_valid_manifest,
    parse_manifest,
    resolve_params,
)

FIXTURES = Path(__file__).resolve().parents[3] / "packages" / "shared" / "fixtures" / "manifest"


def _files(kind: str) -> list[Path]:
    return sorted((FIXTURES / kind).glob("*.json"))


def test_fixture_folders_exist() -> None:
    assert _files("valid"), "no valid fixtures"
    assert _files("invalid"), "no invalid fixtures"


@pytest.mark.parametrize("path", _files("valid"), ids=lambda p: p.stem)
def test_valid_fixture_parses(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    parse_manifest(data)


@pytest.mark.parametrize("path", _files("invalid"), ids=lambda p: p.stem)
def test_invalid_fixture_is_rejected(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    assert not is_valid_manifest(data)


def _adorno():
    return parse_manifest(
        json.loads((FIXTURES / "valid" / "adorno-nombre-spec.json").read_text("utf-8"))
    )


def test_round_trip_keeps_schema_key() -> None:
    assert _adorno().to_json()["schema"] == 1


def test_resolve_params_merges_defaults() -> None:
    params = resolve_params(_adorno(), {"nombre": "Sofía"})
    assert params == {
        "nombre": "Sofía",
        "fuente": "Archivo Black",
        "diametro": 80,
        "agujero_colgar": True,
    }


def test_charset_error_explains_what_is_allowed() -> None:
    with pytest.raises(ParamError, match="solo acepta letras"):
        resolve_params(_adorno(), {"nombre": "Sofía 2"})


def test_number_out_of_range_says_the_limits() -> None:
    with pytest.raises(ParamError, match="entre 60 y 110"):
        resolve_params(_adorno(), {"diametro": 200})


def test_customer_cannot_edit_locked_param() -> None:
    with pytest.raises(ParamError, match="no puede cambiar"):
        resolve_params(_adorno(), {"fuente": "Pacifico"}, customer=True)
