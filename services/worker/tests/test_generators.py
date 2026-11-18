import pytest

from printworker.generators import BY_SLUG, generate
from printworker.generators.shapes import fit_text
from printworker.geometry.validate import check_print_rules
from printworker.manifest import ParamError, parse_manifest, resolve_params


@pytest.mark.parametrize("slug", sorted(BY_SLUG))
def test_builtin_generators_are_printable(slug: str) -> None:
    manifest = parse_manifest(BY_SLUG[slug].manifest)
    asm = generate(manifest, resolve_params(manifest, {}))
    assert asm.is_manifold()
    assert asm.fits()
    assert [p.id for p in asm.parts] == [p.id for p in manifest.parts]
    check_print_rules(asm, manifest, strict=True)


def test_letters_below_the_minimum_fail_with_the_measurement() -> None:
    with pytest.raises(ParamError) as err:
        fit_text("MARIANA GUADALUPE", "Archivo", wanted_cap_mm=8, max_w=30, max_h=10, min_cap_mm=6)
    assert "el mínimo para este modelo es 6 mm" in str(err.value)
    assert str(err.value).startswith("El texto mide ")
