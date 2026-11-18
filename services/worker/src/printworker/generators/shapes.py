"""2D and 3D building blocks for the built-in generators."""

from __future__ import annotations

import math

import numpy as np
from manifold3d import CrossSection, JoinType, Manifold

from ..geometry.text import outline_size as size_of
from ..geometry.text import text_outline
from ..manifest import ParamError

SEGMENTS = 64


def rounded_rect(w: float, h: float, r: float) -> CrossSection:
    r = max(0.0, min(r, w / 2 - 0.01, h / 2 - 0.01))
    core = CrossSection.square((w - 2 * r, h - 2 * r), center=True)
    return core.offset(r, JoinType.Round, circular_segments=SEGMENTS) if r > 0 else core


def circle(r: float, at: tuple[float, float] = (0.0, 0.0)) -> CrossSection:
    return CrossSection.circle(r, SEGMENTS).translate(at)


def polygon(points: list[tuple[float, float]]) -> CrossSection:
    pts = np.asarray(points, dtype=np.float64)
    x, y = pts[:, 0], pts[:, 1]
    if 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) < 0:
        pts = pts[::-1]
    return CrossSection([pts])


def regular_polygon(n: int, r: float, rotation_deg: float = 90.0) -> CrossSection:
    a0 = math.radians(rotation_deg)
    return polygon(
        [
            (r * math.cos(a0 + 2 * math.pi * k / n), r * math.sin(a0 + 2 * math.pi * k / n))
            for k in range(n)
        ]
    )


def star(points: int, r_outer: float, r_inner: float) -> CrossSection:
    pts = []
    for k in range(points * 2):
        r = r_outer if k % 2 == 0 else r_inner
        a = math.pi / 2 + math.pi * k / points
        pts.append((r * math.cos(a), r * math.sin(a)))
    return polygon(pts)


def extrude(section: CrossSection, height: float, z0: float = 0.0) -> Manifold:
    return Manifold.extrude(section, height).translate((0, 0, z0))


def fit_text(
    text: str,
    font: str,
    wanted_cap_mm: float,
    max_w: float,
    max_h: float,
    min_cap_mm: float,
) -> tuple[CrossSection, float]:
    """Text at the wanted cap height, shrunk to fit the box. Fails below the manifest minimum."""
    section = text_outline(text, wanted_cap_mm, font)
    w, h = size_of(section)
    factor = min(1.0, max_w / w if w else 1.0, max_h / h if h else 1.0)
    cap = wanted_cap_mm * factor
    if cap + 1e-6 < min_cap_mm:
        raise ParamError(
            f"El texto mide {cap:.1f} mm de alto; el mínimo para este modelo es {min_cap_mm:g} mm. "
            "Usa un texto más corto o un tamaño mayor."
        )
    if factor < 1.0:
        section = section.scale((factor, factor))
    return section, cap


def blade_cutter(
    shape: CrossSection, wall: float, height: float, flange: float = 4.0, flange_h: float = 2.0
) -> Manifold:
    """Cookie cutter: thin blade along the outline plus a flat flange on the bed."""
    outer = shape.offset(wall, JoinType.Round, circular_segments=24)
    blade = extrude(outer - shape, height)
    rim = extrude(
        shape.offset(wall + flange, JoinType.Round, circular_segments=24) - shape, flange_h
    )
    return blade + rim
