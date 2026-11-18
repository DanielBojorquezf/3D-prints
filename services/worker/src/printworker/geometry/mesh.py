"""Parts and assemblies: the in-memory model every job works on. Units are millimeters, Z up."""

from __future__ import annotations

from dataclasses import dataclass, field, replace

import numpy as np
from manifold3d import Manifold, Mesh

from ..manifest import BUILD_VOLUME_MM

DEFAULT_COLORS = ["#F4F4F2", "#2443D6", "#D62F2F", "#1F2733", "#F2B705", "#2E9E5B"]


@dataclass
class Part:
    id: str
    label: str
    vertices: np.ndarray
    faces: np.ndarray
    slot: int = 1
    color: str = "#CDD5DD"
    filament_id: str | None = None

    @classmethod
    def from_manifold(cls, id: str, label: str, solid: Manifold, **kw) -> Part:
        mesh = solid.to_mesh()
        verts = np.asarray(mesh.vert_properties, dtype=np.float64)[:, :3]
        faces = np.asarray(mesh.tri_verts, dtype=np.int64)
        return cls(id=id, label=label, vertices=verts, faces=faces, **kw)

    def manifold(self) -> Manifold:
        mesh = Mesh(
            vert_properties=np.ascontiguousarray(self.vertices, dtype=np.float32),
            tri_verts=np.ascontiguousarray(self.faces, dtype=np.uint32),
        )
        mesh.merge()
        return Manifold(mesh)

    def is_manifold(self) -> bool:
        if len(self.faces) == 0:
            return False
        solid = self.manifold()
        return solid.status().name == "NoError" and not solid.is_empty()

    def volume(self) -> float:
        solid = self.manifold()
        if solid.status().name == "NoError" and not solid.is_empty():
            return float(solid.volume())
        tri = self.vertices[self.faces]
        return float(
            abs(np.einsum("ij,ij->i", tri[:, 0], np.cross(tri[:, 1], tri[:, 2])).sum() / 6.0)
        )

    def transformed(self, matrix: np.ndarray) -> Part:
        h = np.c_[self.vertices, np.ones(len(self.vertices))]
        verts = (h @ matrix.T)[:, :3]
        faces = self.faces
        if np.linalg.det(matrix[:3, :3]) < 0:
            faces = faces[:, ::-1]
        return replace(self, vertices=verts, faces=faces.copy())


@dataclass
class Assembly:
    parts: list[Part]
    warnings: list[str] = field(default_factory=list)

    def bounds(self) -> tuple[np.ndarray, np.ndarray]:
        pts = np.vstack([p.vertices for p in self.parts if len(p.vertices)])
        return pts.min(axis=0), pts.max(axis=0)

    def size(self) -> np.ndarray:
        lo, hi = self.bounds()
        return hi - lo

    def bbox_json(self) -> dict[str, list[float]]:
        lo, hi = self.bounds()
        r = lambda v: [round(float(x), 2) for x in v]  # noqa: E731
        return {"min": r(lo), "max": r(hi), "size": r(hi - lo)}

    def volume(self) -> float:
        return sum(p.volume() for p in self.parts)

    def triangle_count(self) -> int:
        return int(sum(len(p.faces) for p in self.parts))

    def is_manifold(self) -> bool:
        return all(p.is_manifold() for p in self.parts)

    def fits(self, limit: float = BUILD_VOLUME_MM) -> bool:
        return bool(np.all(self.size() <= limit + 1e-6))

    def transform(self, matrix: np.ndarray) -> Assembly:
        return Assembly([p.transformed(matrix) for p in self.parts], list(self.warnings))

    def on_bed(self) -> Assembly:
        """Centered on XY at the origin with the lowest point at Z = 0."""
        lo, hi = self.bounds()
        m = np.eye(4)
        m[:3, 3] = [-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]]
        return self.transform(m)

    def part(self, part_id: str) -> Part:
        for p in self.parts:
            if p.id == part_id:
                return p
        names = ", ".join(p.id for p in self.parts)
        from ..manifest import ParamError

        raise ParamError(f"La parte «{part_id}» no existe. Partes del modelo: {names}.")

    def filament_map(self) -> dict[str, dict[str, object]]:
        return {
            p.id: {"slot": p.slot, "filament_id": p.filament_id, "color": p.color}
            for p in self.parts
        }

    def apply_filament_map(self, fmap: dict[str, dict[str, object]] | None) -> None:
        for p in self.parts:
            entry = (fmap or {}).get(p.id) or {}
            if entry.get("slot"):
                p.slot = int(entry["slot"])  # type: ignore[arg-type]
            if entry.get("filament_id"):
                p.filament_id = str(entry["filament_id"])
            if entry.get("color"):
                p.color = str(entry["color"])


def scale_matrix(sx: float, sy: float, sz: float) -> np.ndarray:
    return np.diag([sx, sy, sz, 1.0])


def rotation_matrix(x_deg: float = 0, y_deg: float = 0, z_deg: float = 0) -> np.ndarray:
    ax, ay, az = np.radians([x_deg, y_deg, z_deg])
    rx = np.array([[1, 0, 0], [0, np.cos(ax), -np.sin(ax)], [0, np.sin(ax), np.cos(ax)]])
    ry = np.array([[np.cos(ay), 0, np.sin(ay)], [0, 1, 0], [-np.sin(ay), 0, np.cos(ay)]])
    rz = np.array([[np.cos(az), -np.sin(az), 0], [np.sin(az), np.cos(az), 0], [0, 0, 1]])
    m = np.eye(4)
    m[:3, :3] = rz @ ry @ rx
    return m


def align_matrix(src: np.ndarray, dst: np.ndarray) -> np.ndarray:
    """Rotation taking unit vector src onto dst."""
    a = src / np.linalg.norm(src)
    b = dst / np.linalg.norm(dst)
    v = np.cross(a, b)
    c = float(np.dot(a, b))
    m = np.eye(4)
    if np.linalg.norm(v) < 1e-9:
        if c < 0:
            axis = np.array([1.0, 0, 0]) if abs(a[0]) < 0.9 else np.array([0, 1.0, 0])
            axis = np.cross(a, axis)
            axis /= np.linalg.norm(axis)
            m[:3, :3] = 2 * np.outer(axis, axis) - np.eye(3)
        return m
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    m[:3, :3] = np.eye(3) + k + k @ k * (1 / (1 + c))
    return m


def assign_slots(parts: list[Part]) -> list[str]:
    """One AMS slot per distinct filament (or per part when none is set). Returns warnings."""
    keys: list[str] = []
    for p in parts:
        key = p.filament_id or f"part:{p.id}:{p.color}"
        if key not in keys:
            keys.append(key)
    for p in parts:
        key = p.filament_id or f"part:{p.id}:{p.color}"
        p.slot = keys.index(key) + 1
    if len(keys) > 4:
        return [
            f"El modelo usa {len(keys)} filamentos y el AMS tiene 4 ranuras; "
            "hará falta cambiar carretes a mano durante la impresión."
        ]
    return []
