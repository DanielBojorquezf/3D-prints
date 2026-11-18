"""The shop's own parametric models, built with manifold3d. Used when printlab is not installed.

The manifests mirror supabase/migrations/20261117000009_manifiestos.sql (what the seeded versions
carry). The adapter maps `printlab.<name>` to the builtin of the same name.
"""

from __future__ import annotations

import io
import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import numpy as np
from manifold3d import CrossSection, Manifold

from ..geometry.mesh import Assembly, Part
from ..geometry.text import thin_stroke_ratio
from ..manifest import Manifest, parse_manifest
from .shapes import (
    blade_cutter,
    circle,
    extrude,
    fit_text,
    polygon,
    regular_polygon,
    rounded_rect,
    star,
)

WHITE, BLUE, RED, BLACK, GREEN, GRAY = (
    "#F4F4F2",
    "#2443D6",
    "#D62F2F",
    "#1F2733",
    "#2E9E5B",
    "#4A4F57",
)


@dataclass(frozen=True)
class Inputs:
    params: dict[str, Any]
    images: dict[str, bytes]
    manifest: Manifest

    def get(self, key: str, default: Any) -> Any:
        value = self.params.get(key)
        return default if value is None else value

    def zone_min(self, zone_id: str, default: float = 6.0) -> float:
        for zone in self.manifest.text_zones:
            if zone.id == zone_id:
                return zone.min_letter_height_mm
        return default

    @property
    def min_wall(self) -> float:
        return self.manifest.constraints.min_wall_mm


Generator = Callable[[Inputs], Assembly]


def _manifest(
    generator: str, parts: list[dict[str, str]], params: dict[str, Any], **extra: Any
) -> dict[str, Any]:
    return {
        "schema": 1,
        "kind": "parametric",
        "generator": generator,
        "units": "mm",
        "parts": parts,
        "color_mode": "per_part",
        "params": params,
        **extra,
    }


def _nombre(max_len: int, default: str) -> dict[str, Any]:
    return {
        "type": "string",
        "label": "Nombre",
        "min_len": 1,
        "max_len": max_len,
        "default": default,
        "charset": "letters_es_spaces",
        "customer_editable": True,
    }


def _fuente(default: str, editable: bool = False) -> dict[str, Any]:
    out: dict[str, Any] = {
        "type": "enum",
        "label": "Fuente",
        "values": ["Archivo Black", "Pacifico"],
        "default": default,
    }
    if editable:
        out["customer_editable"] = True
    return out


def _text_warnings(section: CrossSection, inp: Inputs) -> list[str]:
    wall = min(inp.min_wall, 1.0)
    if thin_stroke_ratio(section, wall) > 0.25:
        return [
            f"Algunos trazos del texto miden menos de {wall:g} mm; pueden salir incompletos. Usa letras más grandes."
        ]
    return []


# --- llavero-nombre ------------------------------------------------------------------------

LLAVERO = _manifest(
    "printlab.llavero_nombre",
    [
        {"id": "base", "label": "Placa y aro", "default_filament": "pla-azul"},
        {"id": "texto", "label": "Texto", "default_filament": "pla-blanco"},
    ],
    {
        "nombre": _nombre(12, "Sofía"),
        "fuente": _fuente("Archivo Black"),
        "largo": {
            "type": "number",
            "label": "Largo",
            "min": 50,
            "max": 80,
            "step": 5,
            "default": 60,
            "unit": "mm",
        },
        "grosor": {
            "type": "number",
            "label": "Grosor de la placa",
            "min": 2,
            "max": 5,
            "step": 0.5,
            "default": 3,
            "unit": "mm",
        },
        "aro": {"type": "boolean", "label": "Aro para llavero", "default": True},
    },
    text_zones=[{"id": "nombre", "part": "texto", "param": "nombre", "min_letter_height_mm": 6}],
    constraints={"max_colors": 2, "min_wall_mm": 1.2, "fits_build_volume": True},
)


def llavero_nombre(inp: Inputs) -> Assembly:
    largo, grosor, aro = inp.get("largo", 60.0), inp.get("grosor", 3.0), inp.get("aro", True)
    ring = 12.0 if aro else 0.0
    pad = 3.0
    text, cap = fit_text(
        inp.get("nombre", "Sofía"),
        inp.get("fuente", "Archivo Black"),
        10.0,
        largo - ring - 2 * pad,
        16.0,
        inp.zone_min("nombre"),
    )
    _, ymin, _, ymax = text.bounds()
    h = max((ymax - ymin) + 2 * pad, 18.0)
    plate = rounded_rect(largo - ring, h, 4.0).translate((ring / 2, 0))
    if aro:
        cx = -largo / 2 + 6.0
        plate = plate + circle(6.0, (cx, 0)) - circle(2.6, (cx, 0))
    text = text.translate((ring / 2, 0))
    asm = Assembly(
        [
            Part.from_manifold("base", "Placa y aro", extrude(plate, grosor), slot=1, color=BLUE),
            Part.from_manifold("texto", "Texto", extrude(text, 1.2, grosor), slot=2, color=WHITE),
        ]
    )
    asm.warnings += _text_warnings(text, inp)
    return asm


# --- adorno-esfera (printlab.adorno_nombre) ------------------------------------------------

ADORNO = _manifest(
    "printlab.adorno_nombre",
    [
        {"id": "base", "label": "Esfera", "default_filament": "pla-rojo"},
        {"id": "texto", "label": "Texto", "default_filament": "pla-blanco"},
    ],
    {
        "nombre": _nombre(12, "Mateo"),
        "fuente": _fuente("Archivo Black"),
        "diametro": {
            "type": "number",
            "label": "Diámetro",
            "min": 60,
            "max": 110,
            "step": 5,
            "default": 70,
            "unit": "mm",
        },
        "agujero_colgar": {"type": "boolean", "label": "Gancho para colgar", "default": True},
    },
    text_zones=[{"id": "nombre", "part": "texto", "param": "nombre", "min_letter_height_mm": 6}],
    constraints={"max_colors": 2, "min_wall_mm": 1.2, "fits_build_volume": True},
)


def adorno_nombre(inp: Inputs) -> Assembly:
    """Flat-backed ornament (prints without supports): disc, raised rim, hanger tab and name."""
    d = inp.get("diametro", 70.0)
    r = d / 2
    outline = circle(r)
    if inp.get("agujero_colgar", True):
        outline = outline + circle(5.5, (0, r + 2.5)) - circle(2.4, (0, r + 3.0))
    body = extrude(outline, 4.0) + extrude(circle(r) - circle(r - 2.5), 1.2, 4.0)
    text, _ = fit_text(
        inp.get("nombre", "Mateo"),
        inp.get("fuente", "Archivo Black"),
        d * 0.17,
        (r - 4) * 1.6,
        r * 0.8,
        inp.zone_min("nombre"),
    )
    asm = Assembly(
        [
            Part.from_manifold("base", "Esfera", body, slot=1, color=RED),
            Part.from_manifold("texto", "Texto", extrude(text, 1.2, 4.0), slot=2, color=WHITE),
        ]
    )
    asm.warnings += _text_warnings(text, inp)
    return asm


# --- cortador-estrella ---------------------------------------------------------------------

CORTADOR = _manifest(
    "printlab.cortador_estrella",
    [{"id": "cuerpo", "label": "Cortador", "default_filament": "pla-verde"}],
    {
        "tamano": {
            "type": "number",
            "label": "Tamaño",
            "min": 60,
            "max": 150,
            "step": 10,
            "default": 80,
            "unit": "mm",
        },
        "alto": {
            "type": "number",
            "label": "Alto del filo",
            "min": 10,
            "max": 25,
            "step": 1,
            "default": 15,
            "unit": "mm",
        },
        "filo": {
            "type": "number",
            "label": "Grosor del filo",
            "min": 0.6,
            "max": 1.2,
            "step": 0.1,
            "default": 0.8,
            "unit": "mm",
        },
    },
    allowed_operations=["set_params", "set_part_filament", "scale"],
    constraints={"max_colors": 1, "min_wall_mm": 0.6, "fits_build_volume": True},
)


def cortador_estrella(inp: Inputs) -> Assembly:
    r = inp.get("tamano", 80.0) / 2
    solid = blade_cutter(star(5, r, r * 0.5), inp.get("filo", 0.8), inp.get("alto", 15.0))
    return Assembly([Part.from_manifold("cuerpo", "Cortador", solid, color=GREEN)])


# --- litofania-rect ------------------------------------------------------------------------

LITOFANIA = _manifest(
    "printlab.litofania_rect",
    [{"id": "panel", "label": "Panel", "default_filament": "pla-blanco"}],
    {
        "imagen": {"type": "image", "label": "Foto", "customer_editable": True},
        "ancho": {
            "type": "number",
            "label": "Ancho",
            "min": 50,
            "max": 200,
            "step": 5,
            "default": 100,
            "unit": "mm",
        },
        "alto": {
            "type": "number",
            "label": "Alto",
            "min": 50,
            "max": 200,
            "step": 5,
            "default": 150,
            "unit": "mm",
        },
        "grosor_max": {
            "type": "number",
            "label": "Grosor máximo",
            "min": 2,
            "max": 5,
            "step": 0.2,
            "default": 3.2,
            "unit": "mm",
        },
    },
    allowed_operations=["set_params", "scale"],
    constraints={"max_colors": 1, "min_wall_mm": 0.8, "fits_build_volume": True},
)
LITHO_STEP_MM = 0.5
LITHO_BORDER_MM = 3.0


def _litho_darkness(image: bytes | None, nx: int, ny: int) -> np.ndarray:
    """0..1 per grid point (row 0 = bottom edge). Dark pixels become thick."""
    if image:
        from PIL import Image, ImageOps

        img = ImageOps.exif_transpose(Image.open(io.BytesIO(image))).convert("L")
        lum = np.asarray(ImageOps.fit(img, (nx, ny)), dtype=np.float64)[::-1] / 255.0
        return 1.0 - lum
    yy, xx = np.mgrid[0:ny, 0:nx]
    d = np.hypot((xx - nx / 2) / nx, (yy - ny / 2) / ny)
    return np.clip(0.15 + 0.7 * (0.5 + 0.5 * np.cos(d * 4 * math.pi)) * (1 - d), 0, 1)


def heightfield(heights: np.ndarray, step: float) -> tuple[np.ndarray, np.ndarray]:
    """Closed mesh: top surface z = heights, flat bottom at z = 0, vertical sides."""
    ny, nx = heights.shape
    gx, gy = np.meshgrid(np.arange(nx) * step, np.arange(ny) * step)
    n = nx * ny
    verts = np.vstack(
        [np.c_[gx.ravel(), gy.ravel(), heights.ravel()], np.c_[gx.ravel(), gy.ravel(), np.zeros(n)]]
    )
    idx = np.arange(n).reshape(ny, nx)
    v00, v10, v01, v11 = (
        idx[:-1, :-1].ravel(),
        idx[:-1, 1:].ravel(),
        idx[1:, :-1].ravel(),
        idx[1:, 1:].ravel(),
    )
    faces = [
        np.c_[v00, v10, v11],
        np.c_[v00, v11, v01],
        np.c_[v00 + n, v11 + n, v10 + n],
        np.c_[v00 + n, v01 + n, v11 + n],
    ]

    def side(a: np.ndarray, b: np.ndarray, outward_first: bool) -> np.ndarray:
        ab, bb = a + n, b + n
        if outward_first:
            return np.vstack([np.c_[ab, bb, b], np.c_[ab, b, a]])
        return np.vstack([np.c_[ab, b, bb], np.c_[ab, a, b]])

    faces += [
        side(idx[0, :-1], idx[0, 1:], True),
        side(idx[-1, :-1], idx[-1, 1:], False),
        side(idx[:-1, 0], idx[1:, 0], False),
        side(idx[:-1, -1], idx[1:, -1], True),
    ]
    return verts, np.vstack(faces)


def litofania_rect(inp: Inputs) -> Assembly:
    ancho, alto = inp.get("ancho", 100.0), inp.get("alto", 150.0)
    nx, ny = int(round(ancho / LITHO_STEP_MM)) + 1, int(round(alto / LITHO_STEP_MM)) + 1
    image = inp.images.get("imagen")
    lo, hi = 0.8, inp.get("grosor_max", 3.2)
    heights = lo + (hi - lo) * _litho_darkness(image, nx, ny)
    b = int(round(LITHO_BORDER_MM / LITHO_STEP_MM))
    heights[:b, :] = heights[-b:, :] = hi
    heights[:, :b] = heights[:, -b:] = hi
    verts, faces = heightfield(heights, LITHO_STEP_MM)
    asm = Assembly([Part("panel", "Panel", verts, faces, color=WHITE)])
    if image is None:
        asm.warnings.append(
            "No hay foto: se generó un patrón de prueba. Sube la foto del cliente antes de imprimir."
        )
    return asm


# --- maceta-geometrica ---------------------------------------------------------------------

MACETA = _manifest(
    "printlab.maceta_geometrica",
    [
        {"id": "maceta", "label": "Maceta", "default_filament": "petg-gris-oscuro"},
        {"id": "plato", "label": "Plato", "default_filament": "petg-gris-oscuro"},
    ],
    {
        "alto": {
            "type": "number",
            "label": "Alto",
            "min": 60,
            "max": 160,
            "step": 10,
            "default": 90,
            "unit": "mm",
        },
        "caras": {
            "type": "number",
            "label": "Caras",
            "min": 5,
            "max": 12,
            "step": 1,
            "default": 6,
            "unit": "count",
        },
        "drenaje": {"type": "boolean", "label": "Orificio de drenaje", "default": True},
    },
    allowed_operations=["set_params", "set_part_filament", "scale"],
    constraints={"max_colors": 2, "min_wall_mm": 1.6, "fits_build_volume": True},
)


def maceta_geometrica(inp: Inputs) -> Assembly:
    n, h = int(inp.get("caras", 6)), inp.get("alto", 90.0)
    wall, base, twist, flare = max(2.0, inp.min_wall), 2.5, 30.0, 1.3
    r = 35.0 / math.cos(math.pi / n)
    outer = Manifold.extrude(
        regular_polygon(n, r), h, n_divisions=8, twist_degrees=twist, scale_top=(flare, flare)
    )
    inset = wall / math.cos(math.pi / n)
    k = (r * flare - inset) / (r - inset)
    inner = Manifold.extrude(
        regular_polygon(n, r - inset), h, n_divisions=8, twist_degrees=twist, scale_top=(k, k)
    )
    pot = outer - inner.translate((0, 0, base))
    if inp.get("drenaje", True):
        pot = pot - Manifold.cylinder(base * 3, 4.0, circular_segments=32).translate((0, 0, -base))
    pr = r * flare * 0.95
    dish_shape = regular_polygon(n, pr)
    dish = extrude(dish_shape, 2.0) + extrude(dish_shape - regular_polygon(n, pr - 1.6), 8.0)
    dish = dish.translate((r * flare + pr + 6, 0, 0))
    return Assembly(
        [
            Part.from_manifold("maceta", "Maceta", pot, slot=1, color=GRAY),
            Part.from_manifold("plato", "Plato", dish, slot=1, color=GRAY),
        ]
    )


# --- letrero-puerta ------------------------------------------------------------------------

LETRERO = _manifest(
    "printlab.letrero_puerta",
    [
        {"id": "base", "label": "Letrero", "default_filament": "pla-blanco"},
        {"id": "texto", "label": "Texto", "default_filament": "pla-azul"},
    ],
    {
        "nombre": _nombre(14, "Valeria"),
        "fuente": _fuente("Pacifico", editable=True),
        "ancho": {
            "type": "number",
            "label": "Ancho",
            "min": 150,
            "max": 250,
            "step": 10,
            "default": 200,
            "unit": "mm",
        },
        "perforaciones": {"type": "boolean", "label": "Perforaciones para colgar", "default": True},
    },
    text_zones=[{"id": "nombre", "part": "texto", "param": "nombre", "min_letter_height_mm": 8}],
    constraints={"max_colors": 2, "min_wall_mm": 1.2, "fits_build_volume": True},
)


def letrero_puerta(inp: Inputs) -> Assembly:
    w = inp.get("ancho", 200.0)
    h = 80.0
    plate = rounded_rect(w, h, 8.0)
    if inp.get("perforaciones", True):
        for sx in (-1, 1):
            plate = plate - circle(2.6, (sx * (w / 2 - 10), h / 2 - 10))
    text, _ = fit_text(
        inp.get("nombre", "Valeria"),
        inp.get("fuente", "Pacifico"),
        32.0,
        w - 40,
        h - 28,
        inp.zone_min("nombre", 8.0),
    )
    text = text.translate((0, -3))
    asm = Assembly(
        [
            Part.from_manifold("base", "Letrero", extrude(plate, 4.0), slot=1, color=WHITE),
            Part.from_manifold("texto", "Texto", extrude(text, 1.6, 4.0), slot=2, color=BLUE),
        ]
    )
    asm.warnings += _text_warnings(text, inp)
    return asm


# --- cortadores-navidad --------------------------------------------------------------------

NAVIDAD = _manifest(
    "printlab.cortadores_navidad",
    [{"id": "cuerpo", "label": "Cortadores", "default_filament": "pla-rojo"}],
    {
        "tamano": {
            "type": "number",
            "label": "Tamaño",
            "min": 60,
            "max": 120,
            "step": 10,
            "default": 80,
            "unit": "mm",
        },
        "filo": {
            "type": "number",
            "label": "Grosor del filo",
            "min": 0.6,
            "max": 1.2,
            "step": 0.1,
            "default": 0.8,
            "unit": "mm",
        },
    },
    allowed_operations=["set_params", "set_part_filament", "scale"],
    constraints={"max_colors": 1, "min_wall_mm": 0.6, "fits_build_volume": True},
)


def _tree(s: float) -> CrossSection:
    u = s / 70
    out = CrossSection.square((10 * u, 10 * u), center=True).translate((0, -26 * u))
    for i, y in enumerate((-22, -4, 12)):
        out = out + polygon(
            [(-(30 - 6 * i) * u, y * u), ((30 - 6 * i) * u, y * u), (0, (y + 26) * u)]
        )
    return out


def _gingerbread(s: float) -> CrossSection:
    u = s / 70
    leg = rounded_rect(11 * u, 26 * u, 5.5 * u)
    return (
        circle(11 * u, (0, 22 * u))
        + rounded_rect(28 * u, 32 * u, 8 * u).translate((0, -2 * u))
        + rounded_rect(56 * u, 11 * u, 5.5 * u).translate((0, 6 * u))
        + leg.rotate(18).translate((-8 * u, -22 * u))
        + leg.rotate(-18).translate((8 * u, -22 * u))
    )


def _cane(s: float) -> CrossSection:
    u = s / 70
    hook = (circle(15 * u) - circle(8 * u)) ^ CrossSection.square(
        (40 * u, 20 * u), center=True
    ).translate((0, 10 * u))
    shaft = CrossSection.square((7 * u, 48 * u)).translate((8 * u, -48 * u))
    return (hook + shaft).translate((0, 15 * u))


def cortadores_navidad(inp: Inputs) -> Assembly:
    s, wall = inp.get("tamano", 80.0), inp.get("filo", 0.8)
    shapes = [_tree(s), star(5, s / 2, s / 4), _gingerbread(s), _cane(s)]
    gap = s + 16
    solid = Manifold()
    for i, shape in enumerate(shapes):
        solid = solid + blade_cutter(shape, wall, 12.0).translate(
            ((i % 2) * gap, (i // 2) * gap, 0)
        )
    return Assembly([Part.from_manifold("cuerpo", "Cortadores", solid, color=RED)])


# --- soporte-celular -----------------------------------------------------------------------

SOPORTE = _manifest(
    "printlab.soporte_celular",
    [{"id": "cuerpo", "label": "Soporte", "default_filament": "pla-negro"}],
    {
        "angulo": {
            "type": "number",
            "label": "Ángulo",
            "min": 50,
            "max": 80,
            "step": 5,
            "default": 65,
            "unit": "deg",
        },
        "grosor_celular": {
            "type": "number",
            "label": "Grosor del celular con funda",
            "min": 7,
            "max": 14,
            "step": 0.5,
            "default": 9,
            "unit": "mm",
        },
        "hueco_cable": {"type": "boolean", "label": "Hueco para el cable", "default": True},
    },
    allowed_operations=["set_params", "set_part_filament", "scale", "rotate", "place_on_face"],
    constraints={"max_colors": 1, "min_wall_mm": 1.6, "fits_build_volume": True},
)


def soporte_celular(inp: Inputs) -> Assembly:
    a = math.radians(inp.get("angulo", 65.0))
    width = 70.0
    lip_x, lip_t, slot = 6.0, 5.0, inp.get("grosor_celular", 9.0) + 2.0
    back_x = lip_x + lip_t + slot
    length, thick = 95.0, 6.0
    tx, ty = back_x + length * math.cos(a), length * math.sin(a)
    nx, ny = math.sin(a) * thick, -math.cos(a) * thick
    back = polygon([(back_x, 0), (back_x + thick / math.sin(a), 0), (tx + nx, ty + ny), (tx, ty)])
    foot = tx + nx + 12
    profile = (
        CrossSection.square((foot, 5.0))
        + CrossSection.square((lip_t, 18.0)).translate((lip_x, 0))
        + back
        + polygon([(back_x + 8, 0), (foot, 0), (foot, 5), (tx + nx * 0.5, ty * 0.72)])
    )
    solid = Manifold.extrude(profile, width).rotate((90, 0, 0))
    if inp.get("hueco_cable", True):
        solid = solid - Manifold.cube((lip_x + lip_t + 2, 16, 20)).translate(
            (-1, -width / 2 - 8, 2.0)
        )
    return Assembly([Part.from_manifold("cuerpo", "Soporte", solid, color=BLACK)])


@dataclass(frozen=True)
class Builtin:
    slug: str
    manifest: dict[str, Any]
    build: Generator

    @property
    def name(self) -> str:
        return str(self.manifest["generator"]).split(".", 1)[1]


_ALL = [
    Builtin("llavero-nombre", LLAVERO, llavero_nombre),
    Builtin("adorno-esfera", ADORNO, adorno_nombre),
    Builtin("cortador-estrella", CORTADOR, cortador_estrella),
    Builtin("litofania-rect", LITOFANIA, litofania_rect),
    Builtin("maceta-geometrica", MACETA, maceta_geometrica),
    Builtin("letrero-puerta", LETRERO, letrero_puerta),
    Builtin("cortadores-navidad", NAVIDAD, cortadores_navidad),
    Builtin("soporte-celular", SOPORTE, soporte_celular),
]
BUILTINS: dict[str, Builtin] = {b.name: b for b in _ALL}
BY_SLUG: dict[str, Builtin] = {b.slug: b for b in _ALL}


def manifest_for_slug(slug: str) -> Manifest | None:
    b = BY_SLUG.get(slug)
    return parse_manifest(b.manifest) if b else None
