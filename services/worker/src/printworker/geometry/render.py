"""Headless PNG render: orthographic camera, flat shading, painter's algorithm with Pillow.

No OpenGL and no window, so it runs the same on Windows and in Docker.
"""

from __future__ import annotations

import io

import numpy as np
from PIL import Image, ImageDraw

from .mesh import Assembly

BACKGROUND = (0xEE, 0xF1, 0xF4)  # placa
MAX_TRIANGLES = 400_000
MAX_EDGE_PX = 12.0
MAX_SUBDIVIDED = 1_500_000


def _subdivide(tri, cam, color, normals, *, max_edge: float):
    """Split triangles with long projected edges into four, so the depth sort stays local."""
    for _ in range(8):
        e = cam[:, [1, 2, 0], :2] - cam[:, :, :2]
        big = np.linalg.norm(e, axis=2).max(axis=1) > max_edge
        if not big.any() or len(tri) + 3 * int(big.sum()) > MAX_SUBDIVIDED:
            break

        def split(a: np.ndarray) -> np.ndarray:
            v0, v1, v2 = a[:, 0], a[:, 1], a[:, 2]
            m01, m12, m20 = (v0 + v1) / 2, (v1 + v2) / 2, (v2 + v0) / 2
            return np.concatenate(
                [
                    np.stack(t, axis=1)
                    for t in ((v0, m01, m20), (m01, v1, m12), (m20, m12, v2), (m01, m12, m20))
                ]
            )

        tri = np.concatenate([tri[~big], split(tri[big])])
        cam = np.concatenate([cam[~big], split(cam[big])])
        color = np.concatenate([color[~big], np.tile(color[big], (4, 1))])
        normals = np.concatenate([normals[~big], np.tile(normals[big], (4, 1))])
    return tri, cam, color, normals


def _hex(color: str) -> np.ndarray:
    c = color.lstrip("#")
    try:
        return np.array([int(c[i : i + 2], 16) for i in (0, 2, 4)], dtype=np.float64)
    except ValueError:
        return np.array([205, 213, 221], dtype=np.float64)


def camera(azimuth: float, elevation: float) -> np.ndarray:
    """Rows: right, up, forward (into the screen)."""
    az, el = np.radians(azimuth), np.radians(elevation)
    to_eye = np.array([np.cos(el) * np.sin(az), -np.cos(el) * np.cos(az), np.sin(el)])
    forward = -to_eye
    right = np.cross(forward, [0, 0, 1.0])
    right /= np.linalg.norm(right)
    up = np.cross(right, forward)
    return np.vstack([right, up, forward])


def render_png(
    asm: Assembly,
    size: int = 768,
    *,
    azimuth: float = -30.0,
    elevation: float = 28.0,
    supersample: int = 2,
    background: tuple[int, int, int] = BACKGROUND,
) -> bytes:
    asm = asm.on_bed()
    tris, cols = [], []
    for part in asm.parts:
        if len(part.faces):
            tris.append(part.vertices[part.faces])
            cols.append(np.repeat(_hex(part.color)[None], len(part.faces), axis=0))
    w = size * supersample
    img = Image.new("RGB", (w, w), background)
    if tris:
        tri = np.concatenate(tris)
        color = np.concatenate(cols)
        if len(tri) > MAX_TRIANGLES:
            keep = np.random.default_rng(0).choice(len(tri), MAX_TRIANGLES, replace=False)
            tri, color = tri[keep], color[keep]
        rot = camera(azimuth, elevation)
        cam = tri @ rot.T
        flat = cam.reshape(-1, 3)
        lo, hi = flat.min(axis=0), flat.max(axis=0)
        extent = max(hi[0] - lo[0], hi[1] - lo[1], 1e-6)
        scale = (w * 0.86) / extent
        normals = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        tri, cam, color, normals = _subdivide(
            tri, cam, color, normals, max_edge=MAX_EDGE_PX * supersample / scale
        )
        cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
        px = (cam[..., 0] - cx) * scale + w / 2
        py = w / 2 - (cam[..., 1] - cy) * scale

        n = np.linalg.norm(normals, axis=1, keepdims=True)
        normals = np.divide(normals, n, out=np.zeros_like(normals), where=n > 0)
        light = -rot[2] + 0.6 * rot[1] - 0.3 * rot[0]
        light /= np.linalg.norm(light)
        shade = 0.36 + 0.56 * np.abs(normals @ light) + 0.1 * np.clip(normals[:, 2], 0, 1)
        rgb = np.clip(color * shade[:, None], 0, 255).astype(np.uint8)

        # Farthest first; ties broken by the nearest vertex so coplanar caps win over walls.
        order = np.lexsort((-cam[..., 2].min(axis=1), -cam[..., 2].mean(axis=1)))
        draw = ImageDraw.Draw(img)
        pts = np.stack([px, py], axis=-1)
        for i in order:
            c = tuple(int(v) for v in rgb[i])
            p = pts[i]
            draw.polygon(
                [(p[0, 0], p[0, 1]), (p[1, 0], p[1, 1]), (p[2, 0], p[2, 1])], fill=c, outline=c
            )
    if supersample > 1:
        img = img.resize((size, size), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()
