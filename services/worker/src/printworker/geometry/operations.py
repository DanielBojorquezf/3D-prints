"""Deterministic mesh operations of spec §8.4. Pure geometry: no I/O, Spanish ParamError on bad input."""

from __future__ import annotations

import manifold3d as mf
import numpy as np
import trimesh

from ..manifest import ParamError
from .mesh import Assembly, Part, align_matrix, rotation_matrix, scale_matrix
from .text import load_font, outline_size, text_outline

# Face frames: (normal, u axis, v axis). Columns [u, v, n] form a proper rotation, so text placed
# on any face reads correctly when looking at that face from outside.
FACES: dict[
    str, tuple[tuple[float, float, float], tuple[float, float, float], tuple[float, float, float]]
] = {
    "top": ((0, 0, 1), (1, 0, 0), (0, 1, 0)),
    "bottom": ((0, 0, -1), (-1, 0, 0), (0, 1, 0)),
    "front": ((0, -1, 0), (1, 0, 0), (0, 0, 1)),
    "back": ((0, 1, 0), (-1, 0, 0), (0, 0, 1)),
    "left": ((-1, 0, 0), (0, -1, 0), (0, 0, 1)),
    "right": ((1, 0, 0), (0, 1, 0), (0, 0, 1)),
}
FACE_LABELS = {
    "top": "arriba",
    "bottom": "abajo",
    "front": "frente",
    "back": "atrás",
    "left": "izquierda",
    "right": "derecha",
}


def _frame(face: str) -> np.ndarray:
    if face not in FACES:
        raise ParamError(f"La cara «{face}» no existe. Usa: {', '.join(FACES)}.")
    n, u, v = (np.asarray(a, dtype=np.float64) for a in FACES[face])
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2] = u, v, n
    return m


def _keep_footprint(before: Assembly, after: Assembly) -> Assembly:
    """Re-center on the previous XY center and put the lowest point back on the bed."""
    lo0, hi0 = before.bounds()
    lo, hi = after.bounds()
    m = np.eye(4)
    m[:3, 3] = [
        (lo0[0] + hi0[0] - lo[0] - hi[0]) / 2,
        (lo0[1] + hi0[1] - lo[1] - hi[1]) / 2,
        lo0[2] - lo[2],
    ]
    out = after.transform(m)
    out.warnings = list(before.warnings)
    return out


def scale(asm: Assembly, x: float, y: float, z: float) -> Assembly:
    if min(x, y, z) <= 0:
        raise ParamError("La escala debe ser mayor que 0.")
    return _keep_footprint(asm, asm.transform(scale_matrix(x, y, z)))


def rotate(asm: Assembly, x_deg: float = 0, y_deg: float = 0, z_deg: float = 0) -> Assembly:
    return _keep_footprint(asm, asm.transform(rotation_matrix(x_deg, y_deg, z_deg)))


def place_on_face(asm: Assembly, face: str) -> Assembly:
    """Rotate so that `face` rests on the bed."""
    n = _frame(face)[:3, 2]
    return _keep_footprint(asm, asm.transform(align_matrix(n, np.array([0.0, 0.0, -1.0]))))


def _union(asm: Assembly) -> mf.Manifold:
    solid = mf.Manifold()
    for p in asm.parts:
        solid = solid + p.manifold()
    return solid


def _surface_point(
    asm: Assembly, face: str, u: float, v: float
) -> tuple[np.ndarray, np.ndarray, float, float]:
    """Point on the outer surface of `face` at relative (u, v); returns point, frame, face width, height."""
    frame = _frame(face)
    n, uu, vv = frame[:3, 2], frame[:3, 0], frame[:3, 1]
    lo, hi = asm.bounds()
    corners = np.array(
        [[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    )
    pu, pv, pn = corners @ uu, corners @ vv, corners @ n
    cu = pu.min() + u * (pu.max() - pu.min())
    cv = pv.min() + v * (pv.max() - pv.min())
    outside = uu * cu + vv * cv + n * (pn.max() + 5)
    depth = float(pn.max() - pn.min()) + 10
    hits = _union(asm).ray_cast(tuple(outside), tuple(outside - n * depth))
    if not hits:
        raise ParamError(
            f"En esa posición de la cara de {FACE_LABELS[face]} no hay superficie. Mueve el texto más al centro."
        )
    return (
        np.asarray(hits[0].position, dtype=np.float64),
        frame,
        float(pu.max() - pu.min()),
        float(pv.max() - pv.min()),
    )


def add_text(
    asm: Assembly,
    *,
    text: str,
    face: str,
    size_mm: float,
    depth_mm: float,
    mode: str,
    min_letter_mm: float | None,
    font: str = "Archivo",
    u: float = 0.5,
    v: float = 0.5,
    part_id: str | None = None,
) -> Assembly:
    """Emboss (new part on the surface, so it can take its own filament) or engrave (boolean cut)."""
    if min_letter_mm and size_mm + 1e-6 < min_letter_mm:
        raise ParamError(
            f"El texto mide {size_mm:g} mm de alto; el mínimo para este modelo es {min_letter_mm:g} mm."
        )
    load_font(font)
    outline = text_outline(text, size_mm, font)
    width, _ = outline_size(outline)
    point, frame, face_w, face_h = _surface_point(asm, face, u, v)
    if width > face_w + 1e-6:
        raise ParamError(
            f"El texto mide {width:.1f} mm de ancho y la cara de {FACE_LABELS[face]} mide {face_w:.1f} mm. "
            "Usa un texto más corto o una letra más chica."
        )
    place = frame.copy()
    place[:3, 3] = point
    body = _union(asm)
    if mode == "emboss":
        # Start inside the body and subtract it, so the letters follow curved surfaces without overlap.
        slab = mf.Manifold.extrude(outline, depth_mm + 2.0).translate((0, 0, -2.0))
        solid = slab.transform(place[:3, :]) - body
        if solid.is_empty() or solid.volume() < 1e-3:
            raise ParamError("El texto en relieve quedó vacío; revisa la cara y la posición.")
        pid = part_id or _free_id(asm, "texto")
        new = Part.from_manifold(
            pid,
            f"Texto «{text[:20]}»",
            solid,
            slot=max(p.slot for p in asm.parts) + 1,
            color="#1F2733",
        )
        out = Assembly([*asm.parts, new], list(asm.warnings))
    elif mode == "engrave":
        cutter = (
            mf.Manifold.extrude(outline, depth_mm + 2.0)
            .translate((0, 0, -depth_mm))
            .transform(place[:3, :])
        )
        parts = []
        for p in asm.parts:
            cut = p.manifold() - cutter
            parts.append(
                Part.from_manifold(
                    p.id, p.label, cut, slot=p.slot, color=p.color, filament_id=p.filament_id
                )
            )
        out = Assembly(parts, list(asm.warnings))
    else:
        raise ParamError(f"El modo «{mode}» no existe; usa emboss (relieve) o engrave (grabado).")
    return out


HOLE_POSITIONS = ("top_center", "top_left", "top_right", "center")


def add_hole(
    asm: Assembly,
    *,
    diameter_mm: float,
    position: str | dict[str, float],
    purpose: str = "hang",
    depth_mm: float | None = None,
    tolerance_mm: float = 0.2,
    min_wall_mm: float = 1.2,
) -> tuple[Assembly, list[str]]:
    """Vertical hole: through for hanging, blind from the bottom for a magnet (diameter + tolerance)."""
    lo, hi = asm.bounds()
    r = diameter_mm / 2 + (tolerance_mm if purpose == "magnet" else 0.0)
    margin = r + max(min_wall_mm, 1.5)
    cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
    if isinstance(position, dict):
        x, y = cx + float(position["x_mm"]), cy + float(position["y_mm"])
    elif position == "center":
        x, y = cx, cy
    elif position in HOLE_POSITIONS:
        y = hi[1] - margin
        x = {"top_center": cx, "top_left": lo[0] + margin, "top_right": hi[0] - margin}[position]
    else:
        raise ParamError(
            f"La posición «{position}» no existe. Usa {', '.join(HOLE_POSITIONS)} o x_mm/y_mm."
        )
    height = float(hi[2] - lo[2])
    if purpose == "magnet":
        depth = depth_mm or 3.2
        if depth >= height - min_wall_mm:
            raise ParamError(
                f"El hueco del imán mide {depth:g} mm y la pieza {height:.1f} mm de alto; "
                f"deja al menos {min_wall_mm:g} mm de pared arriba."
            )
        cyl = mf.Manifold.cylinder(depth + 0.01, r, r, 64).translate((x, y, lo[2] - 0.01))
    else:
        depth = depth_mm or height
        cyl = mf.Manifold.cylinder(depth + 2, r, r, 64).translate((x, y, hi[2] - depth - 1))
    warnings: list[str] = []
    if min(x - lo[0], hi[0] - x, y - lo[1], hi[1] - y) < r + min_wall_mm:
        warnings.append(
            f"El agujero queda a menos de {min_wall_mm:g} mm del borde; la pared alrededor puede romperse."
        )
    parts = []
    removed = 0.0
    for p in asm.parts:
        solid = p.manifold()
        cut = solid - cyl
        removed += solid.volume() - cut.volume()
        parts.append(
            Part.from_manifold(
                p.id, p.label, cut, slot=p.slot, color=p.color, filament_id=p.filament_id
            )
        )
    if removed < 1e-3:
        raise ParamError("En esa posición no hay material para el agujero. Elige otra posición.")
    return Assembly(parts, list(asm.warnings)), warnings


def repair(asm: Assembly) -> tuple[Assembly, list[str]]:
    """Merge vertices, drop degenerate faces, fix normals and fill holes; then rebuild with manifold3d."""
    parts: list[Part] = []
    notes: list[str] = []
    for p in asm.parts:
        if p.is_manifold():
            parts.append(p)
            continue
        m = trimesh.Trimesh(p.vertices, p.faces, process=True, validate=True)
        m.merge_vertices()
        m.update_faces(m.nondegenerate_faces())
        m.update_faces(m.unique_faces())
        m.remove_unreferenced_vertices()
        trimesh.repair.fix_normals(m)
        trimesh.repair.fill_holes(m)
        fixed = Part(
            p.id,
            p.label,
            np.asarray(m.vertices),
            np.asarray(m.faces),
            p.slot,
            p.color,
            p.filament_id,
        )
        if not fixed.is_manifold():
            open_edges = int(len(trimesh.grouping.group_rows(m.edges_sorted, require_count=1)))
            raise ParamError(
                f"No pude reparar «{p.label}»: le quedan {open_edges} bordes abiertos. "
                "Repárala en Bambu Studio (clic derecho, Reparar modelo) y súbela de nuevo."
            )
        parts.append(fixed)
        notes.append(f"Se reparó «{p.label}».")
    return Assembly(parts, list(asm.warnings)), notes


def split_by_color(asm: Assembly) -> tuple[Assembly, list[str]]:
    """Split every part into its disconnected bodies, largest first."""
    parts: list[Part] = []
    for p in asm.parts:
        pieces = sorted(p.manifold().decompose(), key=lambda s: -s.volume())
        if len(pieces) <= 1:
            parts.append(p)
            continue
        for i, solid in enumerate(pieces, start=1):
            parts.append(
                Part.from_manifold(
                    f"{p.id}_{i}"[:40],
                    f"{p.label} {i}",
                    solid,
                    slot=p.slot,
                    color=p.color,
                    filament_id=p.filament_id,
                )
            )
    if len(parts) == len(asm.parts):
        return asm, ["La malla no tiene cuerpos separados; quedó igual."]
    return Assembly(parts, list(asm.warnings)), [
        f"Quedaron {len(parts)} partes; asigna un filamento a cada una."
    ]


def color_layers(asm: Assembly, layers: list[tuple[float, str | None, str]]) -> Assembly:
    """Cut the model into height bands; each band becomes a part with its filament.

    `layers` is [(from_z_mm, filament_id, color)] sorted ascending, measured from the bed.
    """
    if not layers:
        raise ParamError("Indica al menos una altura con su filamento.")
    zs = [z for z, _, _ in layers]
    if any(b <= a for a, b in zip(zs, zs[1:], strict=False)):
        raise ParamError("Las alturas de los colores deben ir de menor a mayor y sin repetirse.")
    lo, hi = asm.bounds()
    height = float(hi[2] - lo[2])
    if zs[-1] >= height:
        raise ParamError(
            f"El cambio a {zs[-1]:g} mm queda arriba de la pieza, que mide {height:.1f} mm de alto."
        )
    body = _union(asm)
    # Band i spans [from_z_i, from_z_i+1); the first starts below the bed and the last above the top.
    edges = [-1.0, *zs[1:], height + 1]
    side = float(max(hi[0] - lo[0], hi[1] - lo[1])) + 10
    x0, y0 = (lo[0] + hi[0]) / 2 - side / 2, (lo[1] + hi[1]) / 2 - side / 2
    parts: list[Part] = []
    for i, (z0, z1) in enumerate(zip(edges, edges[1:], strict=False)):
        band = body ^ mf.Manifold.cube((side, side, z1 - z0)).translate((x0, y0, lo[2] + z0))
        if band.is_empty():
            continue
        _, filament_id, color = layers[i]
        label = f"Desde {zs[i]:g} mm" if i else "Base"
        parts.append(
            Part.from_manifold(
                f"capa_{i + 1}", label, band, slot=i + 1, color=color, filament_id=filament_id
            )
        )
    return Assembly(parts, list(asm.warnings))


def replace_text_part(
    asm: Assembly, part_id: str, text: str, *, min_letter_mm: float, font: str = "Archivo"
) -> Assembly:
    """set_text on a mesh: drop the text part and build a new one in the same box."""
    old = asm.part(part_id)
    lo, hi = old.vertices.min(axis=0), old.vertices.max(axis=0)
    box_w, box_h, thick = (hi - lo).tolist()
    cap = max(min_letter_mm, box_h * 0.72)
    outline = text_outline(text, cap, font)
    width, _ = outline_size(outline)
    if width > box_w:
        cap = cap * box_w / width
        if cap + 1e-6 < min_letter_mm:
            raise ParamError(
                f"El texto mide {cap:.1f} mm de alto; el mínimo para este modelo es {min_letter_mm:g} mm. Usa un texto más corto."
            )
        outline = text_outline(text, cap, font)
    solid = mf.Manifold.extrude(outline, max(thick, 0.4)).translate(
        ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2])
    )
    new = Part.from_manifold(
        old.id, old.label, solid, slot=old.slot, color=old.color, filament_id=old.filament_id
    )
    return Assembly([new if p.id == part_id else p for p in asm.parts], list(asm.warnings))


def _free_id(asm: Assembly, base: str) -> str:
    ids = {p.id for p in asm.parts}
    if base not in ids:
        return base
    i = 2
    while f"{base}_{i}" in ids:
        i += 1
    return f"{base}_{i}"
