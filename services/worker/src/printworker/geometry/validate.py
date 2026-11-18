"""Print rules every operation checks (spec §8.4): manifold, 256³, colors."""

from __future__ import annotations

from ..manifest import BUILD_VOLUME_MM, MAX_AMS_SLOTS, Manifest, ParamError
from .mesh import Assembly


def size_text(asm: Assembly) -> str:
    x, y, z = asm.size()
    return f"{x:.1f} × {y:.1f} × {z:.1f} mm"


def fit_warning(asm: Assembly) -> str | None:
    if asm.fits():
        return None
    lim = f"{BUILD_VOLUME_MM:g}"
    return (
        f"El modelo mide {size_text(asm)} y no cabe en el volumen de la P2S ({lim} × {lim} × {lim} mm). "
        "Escálalo, gíralo o pártelo en piezas."
    )


def check_print_rules(asm: Assembly, manifest: Manifest | None, *, strict: bool) -> list[str]:
    """Returns warnings. With strict=True (edits and generation), hard rules raise ParamError."""
    warnings: list[str] = list(asm.warnings)
    broken = [p.label for p in asm.parts if not p.is_manifold()]
    if broken:
        msg = (
            f"La malla de {', '.join(broken)} no es manifold (tiene huecos o caras sueltas). "
            "Aplica la operación repair antes de seguir."
        )
        if strict:
            raise ParamError(msg)
        warnings.append(msg)
    fits_required = manifest.constraints.fits_build_volume if manifest else True
    fit = fit_warning(asm)
    if fit:
        if strict and fits_required:
            raise ParamError(fit)
        warnings.append(fit)
    slots = {p.slot for p in asm.parts}
    max_colors = manifest.constraints.max_colors if manifest else MAX_AMS_SLOTS
    if len(slots) > MAX_AMS_SLOTS:
        warnings.append(
            f"El modelo usa {len(slots)} filamentos y el AMS tiene {MAX_AMS_SLOTS} ranuras; "
            "hará falta cambiar carretes a mano."
        )
    elif len(slots) > max_colors:
        warnings.append(f"El modelo usa {len(slots)} colores; este modelo admite {max_colors}.")
    return list(dict.fromkeys(warnings))
