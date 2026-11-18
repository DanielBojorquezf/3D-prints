"""Wake the loop when a job is queued, via Supabase Realtime (Phoenix channels over a websocket).

Polling still runs; this only shortens the wait. Any failure here just falls back to polling.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from collections.abc import Callable

from websockets.sync.client import connect

from .config import Settings, ssl_context

log = logging.getLogger("worker.realtime")

HEARTBEAT_SECONDS = 25.0


def realtime_url(supabase_url: str, key: str) -> str:
    ws = "wss" + supabase_url[5:] if supabase_url.startswith("https") else "ws" + supabase_url[4:]
    return f"{ws}/realtime/v1/websocket?apikey={key}&vsn=1.0.0"


def join_message(key: str) -> dict[str, object]:
    changes = [
        {"event": "INSERT", "schema": "public", "table": "jobs"},
        {"event": "UPDATE", "schema": "public", "table": "jobs", "filter": "status=eq.queued"},
    ]
    return {
        "topic": "realtime:worker-jobs",
        "event": "phx_join",
        "payload": {
            "config": {
                "broadcast": {"self": False},
                "presence": {"key": ""},
                "postgres_changes": changes,
            },
            "access_token": key,
        },
        "ref": "1",
        "join_ref": "1",
    }


def is_job_change(message: dict[str, object]) -> bool:
    return message.get("event") == "postgres_changes"


class RealtimeWaker(threading.Thread):
    def __init__(self, settings: Settings, wake: Callable[[], None], stop: threading.Event) -> None:
        super().__init__(name="realtime", daemon=True)
        self.url = realtime_url(settings.supabase_url, settings.service_role_key)
        self.key = settings.service_role_key
        self.wake = wake
        self.stop_event = stop
        self.connected = threading.Event()

    def run(self) -> None:
        backoff = 1.0
        while not self.stop_event.is_set():
            try:
                self._session()
                backoff = 1.0
            except Exception as exc:  # noqa: BLE001 - any failure falls back to polling
                self.connected.clear()
                log.warning("realtime disconnected; polling continues", extra={"error": str(exc)})
                self.stop_event.wait(backoff)
                backoff = min(backoff * 2, 60.0)

    def _session(self) -> None:
        ssl = ssl_context() if self.url.startswith("wss") else None
        with connect(self.url, ssl=ssl, open_timeout=10, close_timeout=2) as ws:
            ws.send(json.dumps(join_message(self.key)))
            ref = 1
            last_beat = time.monotonic()
            while not self.stop_event.is_set():
                if time.monotonic() - last_beat > HEARTBEAT_SECONDS:
                    ref += 1
                    ws.send(
                        json.dumps(
                            {
                                "topic": "phoenix",
                                "event": "heartbeat",
                                "payload": {},
                                "ref": str(ref),
                            }
                        )
                    )
                    last_beat = time.monotonic()
                try:
                    raw = ws.recv(timeout=1.0)
                except TimeoutError:
                    continue
                message = json.loads(raw)
                if message.get("event") == "phx_reply" and message.get("ref") == "1":
                    status = (message.get("payload") or {}).get("status")
                    if status == "ok":
                        self.connected.set()
                        log.info("realtime subscribed to jobs")
                    else:
                        raise RuntimeError(f"realtime join failed: {message.get('payload')}")
                elif is_job_change(message):
                    self.wake()
