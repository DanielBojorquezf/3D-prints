"""Text outlines from the bundled OFL font (Archivo) as manifold3d cross-sections."""

from __future__ import annotations

import unicodedata
from functools import lru_cache
from pathlib import Path

import manifold3d as mf
import numpy as np
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

from ..manifest import ParamError

FONT_PATH = Path(__file__).resolve().parents[1] / "assets" / "fonts" / "Archivo-Variable.ttf"
FONTS = {
    "Archivo": {"wght": 800, "wdth": 100},
    "Archivo Black": {"wght": 900, "wdth": 100},
    "Archivo Expanded": {"wght": 800, "wdth": 125},
}
CURVE_STEPS = 6


STATIC_FONTS = {"Pacifico": FONT_PATH.parent / "Pacifico-Regular.ttf"}


@lru_cache(maxsize=4)
def load_font(name: str = "Archivo") -> TTFont:
    if name in STATIC_FONTS:
        return TTFont(str(STATIC_FONTS[name]))
    axes = FONTS.get(name, FONTS["Archivo"])
    return instantiateVariableFont(TTFont(str(FONT_PATH)), axes, inplace=False)


class _FlattenPen(BasePen):
    def __init__(self, glyphset: object, dx: float) -> None:
        super().__init__(glyphset)
        self.dx = dx
        self.contours: list[list[tuple[float, float]]] = []
        self.current: list[tuple[float, float]] = []

    def _pt(self, p: tuple[float, float]) -> tuple[float, float]:
        return (p[0] + self.dx, p[1])

    def _moveTo(self, pt):  # noqa: N802
        self.current = [self._pt(pt)]

    def _lineTo(self, pt):  # noqa: N802
        self.current.append(self._pt(pt))

    def _curveToOne(self, p1, p2, p3):  # noqa: N802
        p0 = np.array(self.current[-1]) - [self.dx, 0]
        a, b, c = np.array(p1), np.array(p2), np.array(p3)
        for t in np.linspace(0, 1, CURVE_STEPS + 1)[1:]:
            q = (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t**2 * b + t**3 * c
            self.current.append(self._pt(tuple(q)))

    def _qCurveToOne(self, p1, p2):  # noqa: N802
        p0 = np.array(self.current[-1]) - [self.dx, 0]
        a, b = np.array(p1), np.array(p2)
        for t in np.linspace(0, 1, CURVE_STEPS + 1)[1:]:
            q = (1 - t) ** 2 * p0 + 2 * (1 - t) * t * a + t**2 * b
            self.current.append(self._pt(tuple(q)))

    def _closePath(self):  # noqa: N802
        if len(self.current) >= 3:
            self.contours.append(self.current)
        self.current = []

    _endPath = _closePath


def text_outline(text: str, cap_height_mm: float, font: str = "Archivo") -> mf.CrossSection:
    """Outline of `text` whose capital letters measure `cap_height_mm`, centered at the origin."""
    text = unicodedata.normalize("NFC", text).strip()
    if not text:
        raise ParamError("El texto está vacío; escribe al menos una letra.")
    tt = load_font(font)
    cmap = tt.getBestCmap()
    glyphset = tt.getGlyphSet()
    hmtx = tt["hmtx"]
    scale = cap_height_mm / float(tt["OS/2"].sCapHeight)
    contours: list[list[tuple[float, float]]] = []
    x = 0.0
    for ch in text:
        name = cmap.get(ord(ch))
        if name is None:
            raise ParamError(
                f"La fuente no tiene el carácter «{ch}». Usa letras, números y acentos."
            )
        pen = _FlattenPen(glyphset, x)
        glyphset[name].draw(pen)
        contours.extend(pen.contours)
        x += hmtx[name][0]
    if not contours:
        raise ParamError("El texto no tiene letras visibles.")
    polys = [np.asarray(c, dtype=np.float64) * scale for c in contours]
    section = mf.CrossSection(polys, mf.FillRule.NonZero)
    (x0, y0, x1, y1) = section.bounds()
    return section.translate((-(x0 + x1) / 2, -(y0 + y1) / 2))


def outline_size(section: mf.CrossSection) -> tuple[float, float]:
    x0, y0, x1, y1 = section.bounds()
    return x1 - x0, y1 - y0


def thin_stroke_ratio(section: mf.CrossSection, min_wall_mm: float) -> float:
    """Share of the area lost by a morphological opening of radius min_wall/2 (thin strokes)."""
    area = section.area()
    if area <= 0:
        return 0.0
    opened = section.offset(-min_wall_mm / 2).offset(min_wall_mm / 2)
    return max(0.0, 1.0 - opened.area() / area)


def check_letter_height(height_mm: float, minimum_mm: float) -> None:
    if height_mm + 1e-6 < minimum_mm:
        raise ParamError(
            f"El texto mide {height_mm:.0f} mm de alto; el mínimo para este modelo es {minimum_mm:g} mm."
            if abs(height_mm - round(height_mm)) < 0.05
            else f"El texto mide {height_mm:.1f} mm de alto; el mínimo para este modelo es {minimum_mm:g} mm."
        )
