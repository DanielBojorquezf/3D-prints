"""Command line for the print worker."""

from __future__ import annotations

import argparse
import json
import logging
import os
import signal
import sys
from pathlib import Path

from .loop import WAITING_MESSAGE

__all__ = ["WAITING_MESSAGE", "main"]

log = logging.getLogger("worker")


def init_sentry() -> None:
    dsn = os.environ.get("SENTRY_DSN", "").strip()
    if not dsn:
        log.info("sentry disabled")
        return
    import sentry_sdk

    sentry_sdk.init(dsn=dsn, traces_sample_rate=0.1)
    log.info("sentry enabled")


def run() -> None:
    """Claim and run jobs until SIGINT or SIGTERM; Realtime wakes the loop, polling covers gaps."""
    from .config import Settings
    from .db import SupabaseClient
    from .jobs import HANDLERS
    from .log import configure_logging
    from .loop import Worker
    from .realtime import RealtimeWaker

    configure_logging()
    init_sentry()
    settings = Settings.from_env()
    worker = Worker(settings, SupabaseClient(settings), HANDLERS)
    log.info(
        "worker starting",
        extra={
            "worker_id": settings.worker_id,
            "orca": settings.orca_bin or "no",
            "profiles": str(settings.profiles_dir),
        },
    )

    def handle_stop(signum: int, _frame: object) -> None:
        log.info("worker stopping", extra={"signal": signum})
        worker.stop.set()
        worker.wake.set()

    signal.signal(signal.SIGINT, handle_stop)
    signal.signal(signal.SIGTERM, handle_stop)
    if settings.realtime:
        RealtimeWaker(settings, worker.wake.set, worker.stop).start()
    worker.run_forever()
    sys.exit(1 if worker.poisoned else 0)


def fetch_profiles(tag: str, out: Path) -> None:
    from .slicing.profiles import fetch_profiles as fetch

    provenance = fetch(tag, out)
    print(json.dumps(provenance, ensure_ascii=False, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(prog="worker")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("run", help="Claim and run jobs.")
    prof = sub.add_parser(
        "profiles", help="Regenerate the OrcaSlicer profiles from the official repo."
    )
    prof.add_argument(
        "--tag",
        default=os.environ.get("ORCA_SLICER_VERSION") or "2.5.1",
        help="OrcaSlicer version, e.g. 2.5.1",
    )
    prof.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[2] / "profiles")
    args = parser.parse_args()
    if args.command == "run":
        run()
    elif args.command == "profiles":
        fetch_profiles(args.tag if args.tag.startswith("v") else f"v{args.tag}", args.out)
