"""Slice results and parsing of OrcaSlicer output (.gcode.3mf)."""

from __future__ import annotations

import io
import re
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class SlotUsage:
    slot: int
    model_g: float = 0.0
    purge_g: float = 0.0
    meters: float = 0.0
    filament_id: str | None = None

    @property
    def total_g(self) -> float:
        return round(self.model_g + self.purge_g, 2)


@dataclass
class SliceResult:
    slots: dict[int, SlotUsage]
    print_seconds: int
    plates: int = 1
    color_changes: int = 0
    source: str = "orcaslicer"
    warnings: list[str] = field(default_factory=list)
    raw: dict[str, Any] = field(default_factory=dict)

    @property
    def model_grams(self) -> float:
        return round(sum(s.model_g for s in self.slots.values()), 2)

    @property
    def purge_grams(self) -> float:
        return round(sum(s.purge_g for s in self.slots.values()), 2)

    @property
    def total_grams(self) -> float:
        return round(self.model_grams + self.purge_grams, 2)

    def grams_by_slot(self) -> dict[str, dict[str, Any]]:
        return {
            str(k): {
                "slot": s.slot,
                "filament_id": s.filament_id,
                "model_g": round(s.model_g, 2),
                "purge_g": round(s.purge_g, 2),
                "total_g": s.total_g,
                "meters": round(s.meters, 2),
            }
            for k, s in sorted(self.slots.items())
        }

    def row(self) -> dict[str, Any]:
        return {
            "grams_by_slot": self.grams_by_slot(),
            "model_grams": self.model_grams,
            "purge_grams": self.purge_grams,
            "total_grams": self.total_grams,
            "print_seconds": int(self.print_seconds),
            "plates": int(self.plates),
            "color_changes": int(self.color_changes),
            "source": self.source,
            "raw": {**self.raw, "warnings": self.warnings},
        }

    def summary(self) -> dict[str, Any]:
        return {k: v for k, v in self.row().items() if k != "raw"} | {"warnings": self.warnings}


def _f(value: str | None) -> float:
    try:
        return float(value) if value not in (None, "") else 0.0
    except ValueError:
        return 0.0


def parse_slice_info(xml_text: str) -> dict[str, Any]:
    """Metadata/slice_info.config: per plate prediction (s), weight (g) and per filament used_g/used_m."""
    root = ET.fromstring(xml_text)
    plates = []
    for plate in root.iter("plate"):
        meta = {m.get("key"): m.get("value") for m in plate.findall("metadata")}
        filaments = {}
        for fil in plate.findall("filament"):
            fid = int(fil.get("id", "0"))
            filaments[fid] = {
                "used_g": _f(fil.get("used_g")),
                "used_m": _f(fil.get("used_m")),
                "type": fil.get("type"),
                "color": fil.get("color"),
            }
        plates.append(
            {
                "index": int(_f(meta.get("index")) or len(plates) + 1),
                "prediction": _f(meta.get("prediction")),
                "weight": _f(meta.get("weight")),
                "filaments": filaments,
            }
        )
    return {"plates": plates}


TIME_RE = re.compile(r"(?:(\d+)d\s*)?(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?")


def parse_duration(text: str) -> int:
    m = TIME_RE.search(text.strip())
    if not m or not any(m.groups()):
        return 0
    d, h, mi, s = (int(x) if x else 0 for x in m.groups())
    return d * 86400 + h * 3600 + mi * 60 + s


def _floats(text: str) -> list[float]:
    return [_f(x) for x in re.split(r"[,\s]+", text.strip()) if x]


def parse_gcode(text: str) -> dict[str, Any]:
    """Fallback stats from G-code comments, plus the AMS change sequence (M620 S<n>A)."""
    out: dict[str, Any] = {}
    for line in text.splitlines():
        if not line.startswith(";"):
            continue
        key, _, value = line[1:].partition("=")
        key = key.strip().lower()
        if not value:
            if "total estimated time:" in line:
                out["print_seconds"] = parse_duration(line.split("total estimated time:")[1])
            continue
        if key == "filament used [g]":
            out["used_g"] = _floats(value)
        elif key == "filament used [mm]":
            out["used_mm"] = _floats(value)
        elif key == "total filament used for wipe tower [g]":
            out["tower_g"] = _f(value)
        elif key.startswith("estimated printing time") and "print_seconds" not in out:
            out["print_seconds"] = parse_duration(value)
        elif key in ("total filament change", "total toolchanges"):
            out["changes_reported"] = int(_f(value))
        elif key == "flush_volumes_matrix":
            out["flush_volumes_matrix"] = _floats(value)
        elif key == "flush_multiplier":
            out["flush_multiplier"] = _floats(value)
        elif key == "filament_density":
            out["density"] = _floats(value)
    out["sequence"] = tool_sequence(text)
    out["flush_mm"], out["tower_mm"] = purge_lengths(text)
    return out


SEQ_RE = re.compile(r"^[ \t]*M620 S(\d+)A", re.M)
FLUSH_RE = re.compile(r"^[ \t]*M620\.10 A1 .*?\bL([\d.]+)")
E_RE = re.compile(r"^G[123] .*?\bE(-?[\d.]+)")
TOWER_FEATURES = ("prime tower", "wipe tower")
FILAMENT_AREA_MM2 = 3.14159265 * (1.75 / 2) ** 2


def purge_lengths(gcode: str) -> tuple[dict[int, float], dict[int, float]]:
    """Filament mm flushed at each AMS change (M620.10 A1 L<mm>) and extruded into the prime tower,
    per 0-based filament. Bambu P2S G-code uses relative extrusion (M83)."""
    flush: dict[int, float] = {}
    tower: dict[int, float] = {}
    tool = 0
    in_tower = False
    for line in gcode.splitlines():
        if line.startswith("; FEATURE:"):
            in_tower = line[10:].strip().lower() in TOWER_FEATURES
            continue
        m = SEQ_RE.match(line)
        if m:
            if int(m.group(1)) != 255:
                tool = int(m.group(1))
            continue
        m = FLUSH_RE.match(line)
        if m:
            flush[tool] = flush.get(tool, 0.0) + float(m.group(1))
            continue
        if in_tower:
            m = E_RE.match(line)
            if m and float(m.group(1)) > 0:
                tower[tool] = tower.get(tool, 0.0) + float(m.group(1))
    return flush, tower


def tool_sequence(gcode: str) -> list[int]:
    """Order of filaments loaded through the AMS (0-based), collapsing repeats."""
    seq: list[int] = []
    for m in SEQ_RE.finditer(gcode):
        t = int(m.group(1))
        if t == 255:
            continue
        if not seq or seq[-1] != t:
            seq.append(t)
    return seq


def flush_grams(
    sequence: list[int], matrix: list[float], n: int, multiplier: float, density: list[float]
) -> dict[int, float]:
    """Grams flushed per incoming filament (0-based) for each change in the sequence."""
    out: dict[int, float] = {}
    if not matrix or n == 0:
        return out
    size = int(round(len(matrix) ** 0.5))
    for a, b in zip(sequence, sequence[1:], strict=False):
        if a >= size or b >= size:
            continue
        mm3 = matrix[a * size + b] * multiplier
        rho = density[b] if b < len(density) else (density[0] if density else 1.24)
        out[b] = out.get(b, 0.0) + mm3 * rho / 1000.0
    return out


def read_gcode_3mf(data: bytes) -> tuple[dict[str, Any], str, dict[str, str]]:
    z = zipfile.ZipFile(io.BytesIO(data))
    names = z.namelist()
    info = (
        parse_slice_info(z.read("Metadata/slice_info.config").decode("utf-8"))
        if "Metadata/slice_info.config" in names
        else {"plates": []}
    )
    gcode = ""
    for name in sorted(n for n in names if n.endswith(".gcode")):
        gcode += z.read(name).decode("utf-8", errors="replace")
    project: dict[str, str] = {}
    if "Metadata/project_settings.config" in names:
        import json

        try:
            project = json.loads(z.read("Metadata/project_settings.config"))
        except ValueError:
            project = {}
    return info, gcode, project


def build_result(
    info: dict[str, Any],
    gcode_stats: dict[str, Any],
    project: dict[str, Any],
    slot_of_filament: dict[int, int],
) -> SliceResult:
    """Combine slice_info (primary) and G-code comments (fallback). Filament ids are 1-based."""
    used: dict[int, dict[str, float]] = {}
    seconds = 0.0
    plates = info.get("plates") or []
    for plate in plates:
        seconds += plate["prediction"]
        for fid, fil in plate["filaments"].items():
            u = used.setdefault(fid, {"g": 0.0, "m": 0.0})
            u["g"] += fil["used_g"]
            u["m"] += fil["used_m"]
    source_detail = "slice_info"
    if not used and gcode_stats.get("used_g"):
        source_detail = "gcode"
        for i, g in enumerate(gcode_stats["used_g"], start=1):
            if g > 0:
                mm = gcode_stats.get("used_mm") or []
                used[i] = {"g": g, "m": (mm[i - 1] / 1000) if i - 1 < len(mm) else 0.0}
    if not seconds:
        seconds = float(gcode_stats.get("print_seconds") or 0)

    matrix = gcode_stats.get("flush_volumes_matrix") or _floats(
        ",".join(project.get("flush_volumes_matrix", []))
        if isinstance(project.get("flush_volumes_matrix"), list)
        else str(project.get("flush_volumes_matrix", ""))
    )
    density = gcode_stats.get("density") or [1.24]
    seq = gcode_stats.get("sequence") or []

    def grams(mm: dict[int, float]) -> dict[int, float]:
        return {
            t: v * FILAMENT_AREA_MM2 * (density[t] if t < len(density) else density[0]) / 1000
            for t, v in mm.items()
        }

    tower_by_tool: dict[int, float] = {}
    if gcode_stats.get("flush_mm") or gcode_stats.get("tower_mm"):
        flush_detail = "gcode_lengths"
        flush = grams(gcode_stats.get("flush_mm") or {})
        tower_by_tool = grams(gcode_stats.get("tower_mm") or {})
    else:
        # The P2S G-code flushes the raw matrix volume; flush_multiplier is not applied on top.
        flush_detail = "flush_matrix"
        flush = flush_grams(seq, matrix, len(used), 1.0, density)
    tower = float(gcode_stats.get("tower_g") or 0.0) or sum(tower_by_tool.values())

    slots: dict[int, SlotUsage] = {}
    total_used = sum(u["g"] for u in used.values()) or 1.0
    for fid, u in used.items():
        slot = slot_of_filament.get(fid, fid)
        if tower_by_tool:
            tower_share = tower_by_tool.get(fid - 1, 0.0)
        else:
            tower_share = tower * (u["g"] / total_used if len(used) > 1 else 0.0)
        purge = min(flush.get(fid - 1, 0.0) + tower_share, u["g"])
        s = slots.setdefault(slot, SlotUsage(slot=slot))
        s.model_g += u["g"] - purge
        s.purge_g += purge
        s.meters += u["m"]
    changes = max(0, len(seq) - 1) if seq else int(gcode_stats.get("changes_reported") or 0)
    raw = {
        "detail": source_detail,
        "purge_detail": flush_detail,
        "sequence": seq[:500],
        "tower_g": round(tower, 3),
        "flush_g": {str(k + 1): round(v, 3) for k, v in flush.items()},
        "plates": [{k: v for k, v in p.items() if k != "filaments"} for p in plates],
    }
    return SliceResult(
        slots=slots,
        print_seconds=int(round(seconds)),
        plates=max(1, len(plates)),
        color_changes=changes,
        raw=raw,
    )


def to_dict(result: SliceResult) -> dict[str, Any]:
    d = asdict(result)
    d["slots"] = result.grams_by_slot()
    return d
