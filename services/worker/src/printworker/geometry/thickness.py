"""Approximate wall thickness: cast rays inward from sampled faces and measure the first exit."""

from __future__ import annotations

import numpy as np

from .mesh import Assembly, Part

SAMPLES = 600
RAY_MM = 60.0


def wall_samples(asm: Assembly, seed: int = 0) -> np.ndarray:
    """Thickness samples of the printed object as a whole: embossed letters count with their base."""
    rng = np.random.default_rng(seed)
    out: list[float] = []
    parts = [p for p in asm.parts if p.is_manifold()]
    if not parts:
        return np.asarray(out)
    solid = parts[0].manifold()
    for p in parts[1:]:
        solid = solid + p.manifold()
    union = Part.from_manifold("union", "union", solid)
    tri = union.vertices[union.faces]
    normals = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    areas = np.linalg.norm(normals, axis=1)
    ok = areas > 1e-9
    if not ok.any():
        return np.asarray(out)
    idx = rng.choice(
        np.nonzero(ok)[0],
        size=min(SAMPLES, int(ok.sum())),
        replace=False,
        p=areas[ok] / areas[ok].sum(),
    )
    for i in idx:
        n = normals[i] / areas[i]
        start = tri[i].mean(axis=0) - n * 1e-3
        hits = solid.ray_cast(tuple(start), tuple(start - n * RAY_MM))
        if hits:
            out.append(hits[0].distance * RAY_MM)
    return np.asarray(out)


def thin_wall_warning(asm: Assembly, min_wall_mm: float, share: float = 0.1) -> str | None:
    """Warn when more than `share` of the sampled surface sits on walls thinner than the minimum."""
    try:
        t = wall_samples(asm)
    except Exception:  # noqa: BLE001 - an approximation; never block the analysis
        return None
    if len(t) == 0:
        return None
    thin = t < min_wall_mm
    if thin.mean() <= share:
        return None
    return (
        f"Cerca del {thin.mean() * 100:.0f}% de la superficie está en paredes de menos de {min_wall_mm:g} mm "
        f"(la más delgada mide {t.min():.1f} mm). Pueden salir frágiles o no imprimirse; engrósalas o escala la pieza."
    )
