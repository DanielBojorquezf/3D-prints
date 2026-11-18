"""Deterministic estimate when OrcaSlicer is not available (source='estimate').

grams = (shell + infill share of the interior) × density, per part and slot. Purge comes from a
simulated AMS change sequence layer by layer. Calibrate the constants against real slices
(docs/calibracion.md).
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from ..geometry.mesh import Assembly, Part
from .result import SliceResult, SlotUsage


@dataclass(frozen=True)
class EstimateProfile:
    layer_mm: float = 0.20
    shell_mm: float = 0.9  # 2 walls of 0.42 mm, and top/bottom skins averaged over the surface
    infill: float = 0.15
    infill_overhead: float = 1.1  # pattern overlap and anchors
    density_g_cm3: float = 1.26
    purge_g_per_change: float = 0.45
    change_seconds: float = 55.0
    flow_mm3_s: float = 9.0
    layer_seconds: float = 2.5
    startup_seconds: float = 330.0
    filament_mm2: float = math.pi * (1.75 / 2) ** 2


def _surface_area(part: Part) -> float:
    tri = part.vertices[part.faces]
    return float(
        np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1).sum() / 2
    )


def part_material_mm3(part: Part, prof: EstimateProfile) -> float:
    volume = part.volume()
    shell = min(volume, _surface_area(part) * prof.shell_mm)
    return shell + (volume - shell) * prof.infill * prof.infill_overhead


def change_sequence(asm: Assembly, layer_mm: float) -> list[int]:
    """Greedy AMS order: each layer starts with the slot already loaded when it is present."""
    asm = asm.on_bed()
    ranges = []
    for p in asm.parts:
        z = p.vertices[:, 2]
        ranges.append((p.slot, float(z.min()), float(z.max())))
    top = max(r[2] for r in ranges)
    seq: list[int] = []
    for i in range(max(1, math.ceil(top / layer_mm))):
        zc = (i + 0.5) * layer_mm
        present = sorted({s for s, lo, hi in ranges if lo <= zc <= hi})
        if not present:
            continue
        if seq and seq[-1] in present:
            present.remove(seq[-1])
            present.insert(0, seq[-1])
        for s in present:
            if not seq or seq[-1] != s:
                seq.append(s)
    return seq


def estimate(asm: Assembly, prof: EstimateProfile | None = None) -> SliceResult:
    prof = prof or EstimateProfile()
    slots: dict[int, SlotUsage] = {}
    material = 0.0
    for part in asm.parts:
        mm3 = part_material_mm3(part, prof)
        material += mm3
        s = slots.setdefault(part.slot, SlotUsage(slot=part.slot, filament_id=part.filament_id))
        s.model_g += mm3 * prof.density_g_cm3 / 1000
        s.meters += mm3 / prof.filament_mm2 / 1000
    seq = change_sequence(asm, prof.layer_mm)
    changes = max(0, len(seq) - 1)
    for incoming in seq[1:]:
        slots[incoming].purge_g += prof.purge_g_per_change
    height = float(asm.size()[2])
    layers = math.ceil(height / prof.layer_mm)
    seconds = (
        prof.startup_seconds
        + material / prof.flow_mm3_s
        + layers * prof.layer_seconds
        + changes * prof.change_seconds
    )
    return SliceResult(
        slots=slots,
        print_seconds=int(round(seconds)),
        plates=1,
        color_changes=changes,
        source="estimate",
        warnings=["Estimación por volumen; el rebanado real con OrcaSlicer puede variar ±20%."],
        raw={
            "material_mm3": round(material, 1),
            "layers": layers,
            "sequence": seq[:500],
            "profile": prof.__dict__,
        },
    )
