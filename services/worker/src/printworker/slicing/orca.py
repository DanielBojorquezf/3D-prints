"""Run the OrcaSlicer CLI headless (xvfb) and read its .gcode.3mf."""

from __future__ import annotations

import json
import logging
import shutil
import subprocess
import time
from pathlib import Path

from ..geometry.io import write_3mf
from ..geometry.mesh import Assembly
from .profiles import ProfileSet
from .result import SliceResult, build_result, parse_gcode, read_gcode_3mf

log = logging.getLogger("worker.orca")


class SlicerError(RuntimeError):
    pass


def _filament_files(
    asm: Assembly, profiles: ProfileSet, materials: dict[int, str], workdir: Path
) -> tuple[list[Path], dict[int, int]]:
    """One filament JSON per used slot, in slot order. Returns files and filament index -> slot."""
    slots = sorted({p.slot for p in asm.parts})
    colors = {p.slot: p.color for p in asm.parts}
    files: list[Path] = []
    fil_to_slot: dict[int, int] = {}
    # Orca numbers filaments 1..N by position in --load-filaments; parts point to that index.
    for index, slot in enumerate(range(1, max(slots) + 1), start=1):
        data = json.loads(profiles.filament(materials.get(slot)).read_text(encoding="utf-8"))
        data["filament_colour"] = [colors.get(slot, "#F4F4F2")]
        data["name"] = f"{data.get('name', 'PLA')} ranura {slot}"
        data["filament_settings_id"] = [data["name"]]
        path = workdir / f"filament_{slot}.json"
        path.write_text(json.dumps(data), encoding="utf-8")
        files.append(path)
        fil_to_slot[index] = slot
    return files, fil_to_slot


def slice_assembly(
    asm: Assembly,
    *,
    orca_bin: str,
    profiles: ProfileSet,
    workdir: Path,
    timeout: float,
    materials: dict[int, str] | None = None,
) -> tuple[SliceResult, bytes]:
    """Slice and return the result plus the .gcode.3mf bytes."""
    workdir.mkdir(parents=True, exist_ok=True)
    model = workdir / "input.3mf"
    model.write_bytes(write_3mf(asm, title="slice"))
    filaments, fil_to_slot = _filament_files(asm, profiles, materials or {}, workdir)
    outdir = workdir / "out"
    outdir.mkdir(exist_ok=True)
    out_3mf = outdir / "result.gcode.3mf"
    cmd = [
        orca_bin,
        "--arrange",
        "0",
        "--orient",
        "0",
        "--slice",
        "0",
        "--load-settings",
        f"{profiles.machine};{profiles.process}",
        # Per-part extruders travel in Metadata/model_settings.config; --load-filament-ids is per input file.
        "--load-filaments",
        ";".join(str(f) for f in filaments),
        "--export-3mf",
        out_3mf.name,
        "--outputdir",
        str(outdir),
        str(model),
    ]
    if shutil.which("xvfb-run"):
        cmd = ["xvfb-run", "-a", "-s", "-screen 0 1024x768x24", *cmd]
    started = time.monotonic()
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=workdir)
    except subprocess.TimeoutExpired as exc:
        raise SlicerError(f"OrcaSlicer no terminó en {timeout:.0f} s.") from exc
    elapsed = time.monotonic() - started
    (workdir / "orca.log").write_text(proc.stdout + "\n" + proc.stderr, encoding="utf-8")
    if not out_3mf.exists():
        tail = (proc.stderr or proc.stdout)[-1500:]
        raise SlicerError(f"OrcaSlicer falló (código {proc.returncode}): {tail}")
    data = out_3mf.read_bytes()
    info, gcode, project = read_gcode_3mf(data)
    result = build_result(info, parse_gcode(gcode), project, fil_to_slot)
    result.raw["slicer_seconds"] = round(elapsed, 2)
    result.raw["returncode"] = proc.returncode
    for part in asm.parts:
        if part.slot in result.slots:
            result.slots[part.slot].filament_id = part.filament_id
    log.info(
        "sliced",
        extra={
            "seconds": round(elapsed, 2),
            "grams": result.total_grams,
            "print_seconds": result.print_seconds,
        },
    )
    return result, data
