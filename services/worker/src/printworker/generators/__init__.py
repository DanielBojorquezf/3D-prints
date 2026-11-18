"""Parametric generation: printlab when installed, otherwise the built-in generator of the same name.

printlab lives in a separate repo. The adapter expects:
    printlab.generate(generator: str, params: dict, images: dict[str, bytes]) -> bytes  # a 3MF
with one 3MF object per color part, named with the manifest part ids.
"""

from __future__ import annotations

import importlib
import logging
from typing import Any

from ..geometry.io import read_3mf
from ..geometry.mesh import Assembly
from ..manifest import Manifest, ParamError
from .builtin import BUILTINS, BY_SLUG, Inputs, manifest_for_slug

log = logging.getLogger("worker.generators")

__all__ = ["BUILTINS", "BY_SLUG", "generate", "manifest_for_slug", "printlab_available"]


def _printlab() -> Any | None:
    try:
        lib = importlib.import_module("printlab")
    except ImportError:
        return None
    return lib if callable(getattr(lib, "generate", None)) else None


def printlab_available() -> bool:
    return _printlab() is not None


def generate(
    manifest: Manifest, params: dict[str, Any], images: dict[str, bytes] | None = None
) -> Assembly:
    name = manifest.generator or ""
    images = images or {}
    labels = {p.id: p.label for p in manifest.parts}
    lib = _printlab() if name.startswith("printlab.") else None
    if lib is not None:
        asm = read_3mf(lib.generate(name, params, images))
        for part in asm.parts:
            part.label = labels.get(part.id, part.label)
        return asm
    short = name.split(".", 1)[-1]
    builtin = BUILTINS.get(short)
    if builtin is None:
        known = ", ".join(f"printlab.{k}" for k in sorted(BUILTINS))
        raise ParamError(
            f"El generador {name} no está disponible en este worker (printlab no está instalado). "
            f"Generadores integrados: {known}."
        )
    asm = builtin.build(Inputs(params=params, images=images, manifest=manifest))
    declared = set(labels)
    produced = {p.id for p in asm.parts}
    if not produced <= declared:
        raise ParamError(
            f"El generador produjo partes que el manifiesto no declara: {', '.join(sorted(produced - declared))}."
        )
    for part in asm.parts:
        part.label = labels[part.id]
    return asm
