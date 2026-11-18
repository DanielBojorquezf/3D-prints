"""Full (flattened) OrcaSlicer profiles for the P2S, resolved from the official BBL profile tree.

OrcaSlicer 2.5 ships its bundled profiles packed (BBL.opc), so we resolve the same files from the
source tree at the pinned tag: every `inherits` and `include` is merged into one JSON per profile.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx

from ..config import ssl_context

RAW = "https://raw.githubusercontent.com/OrcaSlicer/OrcaSlicer/{tag}/resources/profiles/BBL/{category}/{name}.json"
META_KEYS = {"inherits", "include", "instantiation"}

# What the shop uses: P2S 0.4 mm nozzle, 0.20 mm Standard, Bambu PLA Basic and PETG Basic.
WANTED = {
    "machine": ["Bambu Lab P2S 0.4 nozzle"],
    "process": ["0.20mm Standard @BBL P2S"],
    "filament": ["Bambu PLA Basic @BBL P2S", "Bambu PETG Basic @BBL P2S 0.4 nozzle"],
}
FILES = {
    "machine": "machine.json",
    "process": "process.json",
    "filament:Bambu PLA Basic @BBL P2S": "filament_pla.json",
    "filament:Bambu PETG Basic @BBL P2S 0.4 nozzle": "filament_petg.json",
}


class Resolver:
    def __init__(self, tag: str, client: httpx.Client | None = None) -> None:
        self.tag = tag
        self.http = client or httpx.Client(timeout=30, verify=ssl_context())
        self.cache: dict[tuple[str, str], dict[str, Any]] = {}
        self.chain: dict[str, list[str]] = {}

    def raw(self, category: str, name: str) -> dict[str, Any]:
        key = (category, name)
        if key not in self.cache:
            url = RAW.format(tag=self.tag, category=category, name=quote(name))
            resp = self.http.get(url)
            resp.raise_for_status()
            self.cache[key] = resp.json()
        return self.cache[key]

    def resolve(self, category: str, name: str, trail: list[str] | None = None) -> dict[str, Any]:
        trail = trail if trail is not None else []
        trail.append(name)
        data = self.raw(category, name)
        out: dict[str, Any] = {}
        if data.get("inherits"):
            out.update(self.resolve(category, data["inherits"], trail))
        for inc in data.get("include") or []:
            out.update(
                {
                    k: v
                    for k, v in self.resolve(category, inc, trail).items()
                    if k not in ("name", "type", "from", "setting_id")
                }
            )
        out.update({k: v for k, v in data.items() if k not in META_KEYS})
        return out


def fetch_profiles(tag: str, out_dir: Path) -> list[Path]:
    """Download and flatten the WANTED profiles into out_dir. Returns the written files."""
    resolver = Resolver(tag)
    out_dir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    provenance: dict[str, Any] = {
        "orcaslicer_tag": tag,
        "source": RAW.split("{category}")[0].format(tag=tag),
        "profiles": {},
    }
    for category, names in WANTED.items():
        for name in names:
            trail: list[str] = []
            data = resolver.resolve(category, name, trail)
            data["from"] = "User"
            data["name"] = name
            fname = FILES.get(f"{category}:{name}") or FILES[category]
            path = out_dir / fname
            path.write_text(
                json.dumps(data, indent=2, ensure_ascii=False, sort_keys=True) + "\n",
                encoding="utf-8",
            )
            provenance["profiles"][fname] = {
                "name": name,
                "category": category,
                "merged_from": trail,
            }
            written.append(path)
    (out_dir / "provenance.json").write_text(
        json.dumps(provenance, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return written


@dataclass(frozen=True)
class ProfileSet:
    machine: Path
    process: Path
    filaments: dict[str, Path]

    @classmethod
    def load(cls, directory: Path) -> ProfileSet:
        return cls(
            machine=directory / "machine.json",
            process=directory / "process.json",
            filaments={
                "PLA": directory / "filament_pla.json",
                "PETG": directory / "filament_petg.json",
            },
        )

    def exists(self) -> bool:
        return (
            self.machine.exists()
            and self.process.exists()
            and all(p.exists() for p in self.filaments.values())
        )

    def filament(self, material: str | None) -> Path:
        return self.filaments.get((material or "PLA").upper(), self.filaments["PLA"])

    def density(self, material: str | None) -> float:
        try:
            data = json.loads(self.filament(material).read_text(encoding="utf-8"))
            return float(data["filament_density"][0])
        except (OSError, KeyError, ValueError, IndexError):
            return 1.24
