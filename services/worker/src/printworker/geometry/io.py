"""Read STL/OBJ/3MF/STEP and write 3MF (one object per part, with AMS slot) and GLB."""

from __future__ import annotations

import io
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import PurePosixPath

import numpy as np
import trimesh

from ..manifest import BUILD_VOLUME_MM
from .mesh import DEFAULT_COLORS, Assembly, Part

NS = {
    "m": "http://schemas.microsoft.com/3dmanufacturing/core/2015/02",
    "p": "http://schemas.microsoft.com/3dmanufacturing/production/2015/06",
}
P_PATH = f"{{{NS['p']}}}path"
SUPPORTED = (".stl", ".obj", ".3mf", ".step", ".stp")


class MeshLoadError(ValueError):
    """Spanish message for the team."""


def _slug(name: str, fallback: str) -> str:
    s = re.sub(r"[^a-z0-9_]+", "_", name.lower()).strip("_")
    if not s or not s[0].isalpha():
        s = f"{fallback}_{s}" if s else fallback
    return s[:40]


def _unique(parts: list[Part]) -> list[Part]:
    seen: dict[str, int] = {}
    for p in parts:
        base = p.id
        if base in seen:
            seen[base] += 1
            p.id = f"{base}_{seen[base]}"[:40]
        else:
            seen[base] = 1
    return parts


def load_model(data: bytes, filename: str) -> Assembly:
    ext = PurePosixPath(filename.lower()).suffix
    if ext not in SUPPORTED:
        raise MeshLoadError(
            f"El formato {ext or 'sin extensión'} no se puede leer. Sube STL, OBJ, 3MF o STEP."
        )
    if ext == ".3mf":
        return load_own_3mf(data)
    if ext in (".step", ".stp"):
        return _read_step(data)
    try:
        loaded = trimesh.load(io.BytesIO(data), file_type=ext[1:], process=True)
    except Exception as exc:  # noqa: BLE001
        raise MeshLoadError(f"No se pudo leer el archivo {ext.upper()[1:]}: {exc}.") from exc
    geoms = loaded.geometry.items() if isinstance(loaded, trimesh.Scene) else [("cuerpo", loaded)]
    parts = []
    for i, (name, geom) in enumerate(geoms):
        if not isinstance(geom, trimesh.Trimesh) or len(geom.faces) == 0:
            continue
        parts.append(
            Part(
                id=_slug(str(name), f"parte_{i + 1}"),
                label=str(name)[:60] or f"Parte {i + 1}",
                vertices=np.asarray(geom.vertices, dtype=np.float64),
                faces=np.asarray(geom.faces, dtype=np.int64),
                color=DEFAULT_COLORS[i % len(DEFAULT_COLORS)],
            )
        )
    if not parts:
        raise MeshLoadError(
            "El archivo no tiene triángulos. Revisa que sea una malla y no un dibujo 2D."
        )
    return Assembly(_unique(parts))


def _read_step(data: bytes) -> Assembly:
    try:
        from OCP.BRepMesh import BRepMesh_IncrementalMesh  # noqa: F401
    except ImportError as exc:
        raise MeshLoadError(
            "Este worker no tiene OpenCascade para leer STEP. Exporta el modelo como STL o 3MF "
            "desde tu programa de CAD, o instala el extra `step` del worker (cadquery-ocp)."
        ) from exc
    import tempfile

    from OCP.BRep import BRep_Tool
    from OCP.BRepMesh import BRepMesh_IncrementalMesh
    from OCP.IFSelect import IFSelect_RetDone
    from OCP.STEPControl import STEPControl_Reader
    from OCP.TopAbs import TopAbs_FACE
    from OCP.TopExp import TopExp_Explorer
    from OCP.TopLoc import TopLoc_Location
    from OCP.TopoDS import TopoDS

    with tempfile.NamedTemporaryFile(suffix=".step", delete=False) as tmp:
        tmp.write(data)
    reader = STEPControl_Reader()
    if reader.ReadFile(tmp.name) != IFSelect_RetDone:
        raise MeshLoadError("El archivo STEP está dañado o no es STEP AP203/AP214.")
    reader.TransferRoots()
    shape = reader.OneShape()
    BRepMesh_IncrementalMesh(shape, 0.05, False, 0.3, True)
    verts: list[np.ndarray] = []
    faces: list[np.ndarray] = []
    offset = 0
    exp = TopExp_Explorer(shape, TopAbs_FACE)
    while exp.More():
        face = TopoDS.Face_s(exp.Current())
        loc = TopLoc_Location()
        tri = BRep_Tool.Triangulation_s(face, loc)
        if tri is not None:
            trsf = loc.Transformation()
            pts = np.array(
                [[*tri.Node(i).Transformed(trsf).Coord()] for i in range(1, tri.NbNodes() + 1)]
            )
            idx = np.array([tri.Triangle(i).Get() for i in range(1, tri.NbTriangles() + 1)]) - 1
            if face.Orientation().name == "TopAbs_REVERSED":
                idx = idx[:, ::-1]
            verts.append(pts)
            faces.append(idx + offset)
            offset += len(pts)
        exp.Next()
    if not faces:
        raise MeshLoadError("El archivo STEP no tiene superficies que se puedan mallar.")
    m = trimesh.Trimesh(np.vstack(verts), np.vstack(faces), process=True)
    return Assembly([Part("cuerpo", "Cuerpo", np.asarray(m.vertices), np.asarray(m.faces))])


# --- 3MF ---------------------------------------------------------------------------------


def _matrix(transform: str | None) -> np.ndarray:
    m = np.eye(4)
    if transform:
        v = [float(x) for x in transform.split()]
        if len(v) == 12:
            m[:3, :3] = np.array(v[:9]).reshape(3, 3).T
            m[:3, 3] = v[9:12]
    return m


def _model_path(z: zipfile.ZipFile) -> str:
    try:
        rels = ET.fromstring(z.read("_rels/.rels"))
        for rel in rels:
            if rel.get("Type", "").endswith("/3dmodel"):
                return rel.get("Target", "").lstrip("/")
    except KeyError:
        pass
    return "3D/3dmodel.model"


def _bambu_settings(z: zipfile.ZipFile) -> dict[str, dict[str, str]]:
    """Object or part id -> {name, extruder} from Bambu/Orca Metadata/model_settings.config."""
    out: dict[str, dict[str, str]] = {}
    try:
        root = ET.fromstring(z.read("Metadata/model_settings.config"))
    except (KeyError, ET.ParseError):
        return out
    for obj in root.iter("object"):
        meta = {m.get("key"): m.get("value") for m in obj.findall("metadata")}
        out[f"o{obj.get('id')}"] = {k: v for k, v in meta.items() if k and v}
        for part in obj.findall("part"):
            pm = {m.get("key"): m.get("value") for m in part.findall("metadata")}
            out[f"o{obj.get('id')}p{part.get('id')}"] = {k: v for k, v in pm.items() if k and v}
    return out


def read_3mf(data: bytes) -> Assembly:
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise MeshLoadError("El 3MF está dañado: no es un archivo ZIP válido.") from exc
    docs: dict[str, ET.Element] = {}

    def doc(path: str) -> ET.Element:
        path = path.lstrip("/")
        if path not in docs:
            try:
                docs[path] = ET.fromstring(z.read(path))
            except KeyError as exc:
                raise MeshLoadError(
                    f"El 3MF hace referencia a {path}, que no viene en el archivo."
                ) from exc
        return docs[path]

    def objects(path: str) -> dict[str, ET.Element]:
        return {o.get("id", ""): o for o in doc(path).iter(f"{{{NS['m']}}}object")}

    settings = _bambu_settings(z)
    main = _model_path(z)
    parts: list[Part] = []
    painted = False

    def walk(path: str, oid: str, matrix: np.ndarray, top: str, name_hint: str) -> None:
        nonlocal painted
        obj = objects(path).get(oid)
        if obj is None:
            raise MeshLoadError(f"El 3MF hace referencia al objeto {oid}, que no existe.")
        mesh = obj.find("m:mesh", NS)
        if mesh is not None:
            verts = np.array(
                [
                    [float(v.get("x")), float(v.get("y")), float(v.get("z"))]
                    for v in mesh.iterfind("m:vertices/m:vertex", NS)
                ],
                dtype=np.float64,
            )
            tris = list(mesh.iterfind("m:triangles/m:triangle", NS))
            faces = np.array(
                [[int(t.get("v1")), int(t.get("v2")), int(t.get("v3"))] for t in tris],
                dtype=np.int64,
            )
            painted = painted or any(
                t.get("paint_color") or t.get("slic3rpe:mmu_segmentation") for t in tris[:2000]
            )
            if len(faces) == 0:
                return
            meta = settings.get(f"o{top}p{oid}") or settings.get(f"o{oid}") or {}
            name = meta.get("name") or obj.get("name") or name_hint
            i = len(parts)
            part = Part(
                id=_slug(name, f"parte_{i + 1}"),
                label=name[:60],
                vertices=verts,
                faces=faces,
                slot=int(
                    meta.get("extruder") or (settings.get(f"o{top}") or {}).get("extruder") or 1
                ),
                color=DEFAULT_COLORS[i % len(DEFAULT_COLORS)],
            )
            parts.append(part.transformed(matrix))
            return
        for comp in obj.iterfind("m:components/m:component", NS):
            walk(
                comp.get(P_PATH) or path,
                comp.get("objectid", ""),
                matrix @ _matrix(comp.get("transform")),
                top,
                obj.get("name") or name_hint,
            )

    build = doc(main).find("m:build", NS)
    if build is None:
        raise MeshLoadError(
            "El 3MF no tiene sección build; ábrelo y vuelve a guardarlo en Bambu Studio."
        )
    for n, item in enumerate(build.iterfind("m:item", NS)):
        oid = item.get("objectid", "")
        walk(item.get(P_PATH) or main, oid, _matrix(item.get("transform")), oid, f"Parte {n + 1}")
    if not parts:
        raise MeshLoadError("El 3MF no tiene mallas.")
    asm = Assembly(_unique(parts))
    if painted:
        asm.warnings.append(
            "El 3MF trae color pintado sobre la malla; aquí se ve por partes y el pintado no se conserva."
        )
    return asm


def _fmt(x: float) -> str:
    return f"{x:.4f}".rstrip("0").rstrip(".") or "0"


CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
 <Default Extension="png" ContentType="image/png"/>
 <Default Extension="config" ContentType="text/xml"/>
</Types>"""
RELS = """<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>"""


def write_3mf(asm: Assembly, *, title: str = "", thumbnail_png: bytes | None = None) -> bytes:
    """One mesh object per part, grouped as components of a single object centered on the P2S bed.

    Metadata/model_settings.config carries the AMS slot (extruder) per part in the format that
    Bambu Studio and OrcaSlicer read, so each part keeps its filament when opened or sliced. Parts
    must stay one object: separate objects that touch are moved apart by arrange or rejected as
    G-code conflicts.
    """
    asm = asm.on_bed()
    center = BUILD_VOLUME_MM / 2
    out = io.StringIO()
    out.write('<?xml version="1.0" encoding="UTF-8"?>\n')
    out.write(
        '<model unit="millimeter" xml:lang="es-MX" '
        'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n'
    )
    out.write(f' <metadata name="Title">{_xml(title)}</metadata>\n')
    out.write(' <metadata name="Application">Impresiones print-worker</metadata>\n')
    out.write(" <resources>\n")
    for i, part in enumerate(asm.parts, start=1):
        out.write(
            f'  <object id="{i}" type="model" name="{_xml(part.label)}">\n   <mesh>\n    <vertices>\n'
        )
        out.writelines(
            f'     <vertex x="{_fmt(x)}" y="{_fmt(y)}" z="{_fmt(z)}"/>\n'
            for x, y, z in part.vertices
        )
        out.write("    </vertices>\n    <triangles>\n")
        out.writelines(f'     <triangle v1="{a}" v2="{b}" v3="{c}"/>\n' for a, b, c in part.faces)
        out.write("    </triangles>\n   </mesh>\n  </object>\n")
    group = len(asm.parts) + 1
    name = title or (asm.parts[0].label if asm.parts else "Modelo")
    out.write(f'  <object id="{group}" type="model" name="{_xml(name)}">\n   <components>\n')
    for i in range(1, group):
        out.write(f'    <component objectid="{i}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>\n')
    out.write("   </components>\n  </object>\n")
    out.write(" </resources>\n <build>\n")
    out.write(
        f'  <item objectid="{group}" transform="1 0 0 0 1 0 0 0 1 {center:g} {center:g} 0" printable="1"/>\n'
    )
    out.write(" </build>\n</model>\n")

    first_slot = asm.parts[0].slot if asm.parts else 1
    cfg = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        "<config>",
        f'  <object id="{group}">',
        f'    <metadata key="name" value="{_xml(name)}"/>',
        f'    <metadata key="extruder" value="{first_slot}"/>',
    ]
    for i, part in enumerate(asm.parts, start=1):
        cfg += [
            f'    <part id="{i}" subtype="normal_part">',
            f'      <metadata key="name" value="{_xml(part.label)}"/>',
            f'      <metadata key="extruder" value="{part.slot}"/>',
            "    </part>",
        ]
    cfg += [
        "  </object>",
        "  <plate>",
        '    <metadata key="plater_id" value="1"/>',
        "    <model_instance>",
        f'      <metadata key="object_id" value="{group}"/>',
        '      <metadata key="instance_id" value="0"/>',
        "    </model_instance>",
        "  </plate>",
        "</config>",
    ]

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", CONTENT_TYPES)
        z.writestr("_rels/.rels", RELS)
        z.writestr("3D/3dmodel.model", out.getvalue())
        z.writestr("Metadata/model_settings.config", "\n".join(cfg))
        z.writestr(
            "Metadata/impresiones_parts.json",
            __import__("json").dumps(
                [
                    {
                        "id": p.id,
                        "label": p.label,
                        "slot": p.slot,
                        "filament_id": p.filament_id,
                        "color": p.color,
                    }
                    for p in asm.parts
                ],
                ensure_ascii=False,
            ),
        )
        if thumbnail_png:
            z.writestr("Metadata/thumbnail.png", thumbnail_png)
    return buf.getvalue()


def read_part_meta(data: bytes) -> list[dict[str, object]]:
    try:
        import json

        return json.loads(zipfile.ZipFile(io.BytesIO(data)).read("Metadata/impresiones_parts.json"))
    except (KeyError, zipfile.BadZipFile, ValueError):
        return []


def load_own_3mf(data: bytes) -> Assembly:
    """Read a 3MF; when write_3mf made it, restore part ids, slots and filaments too."""
    asm = read_3mf(data)
    meta = read_part_meta(data)
    if len(meta) == len(asm.parts):
        for part, m in zip(asm.parts, meta, strict=True):
            part.id = str(m["id"])
            part.label = str(m["label"])
            part.slot = int(m.get("slot") or 1)  # type: ignore[arg-type]
            part.filament_id = m.get("filament_id")  # type: ignore[assignment]
            part.color = str(m.get("color") or part.color)
    return asm


def _xml(s: str) -> str:
    return s.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;").replace(">", "&gt;")


def _hex_rgba(color: str) -> list[float]:
    c = color.lstrip("#")
    if len(c) != 6:
        return [0.8, 0.8, 0.8, 1.0]
    return [int(c[i : i + 2], 16) / 255 for i in (0, 2, 4)] + [1.0]


def write_glb(asm: Assembly) -> bytes:
    """GLB with one node per part (named by part id), Y up as glTF expects."""
    scene = trimesh.Scene()
    to_y_up = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], dtype=np.float64)
    for part in asm.on_bed().parts:
        mesh = trimesh.Trimesh(part.vertices, part.faces, process=False)
        mesh.apply_transform(to_y_up)
        mesh.visual = trimesh.visual.TextureVisuals(
            material=trimesh.visual.material.PBRMaterial(
                name=part.id,
                baseColorFactor=_hex_rgba(part.color),
                metallicFactor=0.0,
                roughnessFactor=0.7,
            )
        )
        scene.add_geometry(mesh, node_name=part.id, geom_name=part.id)
    return scene.export(file_type="glb")
