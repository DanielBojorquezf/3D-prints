"""Worker settings from the environment."""

from __future__ import annotations

import os
import socket
import ssl
from dataclasses import dataclass, field
from pathlib import Path

PACKAGE_DIR = Path(__file__).resolve().parent
DEFAULT_PROFILES_DIR = PACKAGE_DIR.parents[1] / "profiles"


def _float(name: str, default: float) -> float:
    raw = os.environ.get(name, "").strip()
    return float(raw) if raw else default


def ssl_context() -> ssl.SSLContext:
    """System trust store. On Windows it includes local CAs (Avast); in Docker, SSL_CERT_FILE."""
    ctx = ssl.create_default_context()
    cafile = os.environ.get("SSL_CERT_FILE")
    if cafile and Path(cafile).exists():
        ctx.load_verify_locations(cafile)
    return ctx


@dataclass(frozen=True)
class Settings:
    supabase_url: str
    service_role_key: str
    worker_id: str
    poll_seconds: float = 5.0
    heartbeat_seconds: float = 15.0
    realtime: bool = True
    models_bucket: str = "models"
    orca_bin: str | None = None
    orca_version: str = ""
    profiles_dir: Path = DEFAULT_PROFILES_DIR
    job_types: tuple[str, ...] = field(default_factory=tuple)

    @classmethod
    def from_env(cls) -> Settings:
        url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
        key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        if not url or not key:
            raise SystemExit(
                "Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY. "
                "Cópialas de apps/web/.env.local o del panel de Supabase."
            )
        types = tuple(t for t in os.environ.get("WORKER_JOB_TYPES", "").split(",") if t.strip())
        orca = os.environ.get("ORCA_SLICER_BIN", "").strip() or None
        return cls(
            supabase_url=url,
            service_role_key=key,
            worker_id=os.environ.get("WORKER_ID", "").strip()
            or f"{socket.gethostname()}-{os.getpid()}",
            poll_seconds=_float("WORKER_POLL_SECONDS", 5.0),
            heartbeat_seconds=_float("WORKER_HEARTBEAT_SECONDS", 15.0),
            realtime=os.environ.get("WORKER_REALTIME", "1") != "0",
            orca_bin=orca if orca and Path(orca).exists() else None,
            orca_version=os.environ.get("ORCA_SLICER_VERSION", ""),
            profiles_dir=Path(os.environ.get("WORKER_PROFILES_DIR", "") or DEFAULT_PROFILES_DIR),
            job_types=types,
        )
