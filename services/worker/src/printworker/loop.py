"""Job loop: claim, heartbeat, per-job timeout, retries and graceful shutdown (spec §10)."""

from __future__ import annotations

import logging
import shutil
import tempfile
import threading
import time
from collections.abc import Callable, Mapping
from pathlib import Path
from typing import Any

from .config import Settings
from .db import Db

log = logging.getLogger("worker")

WAITING_MESSAGE = "worker waiting for jobs"
SHUTDOWN_GRACE_SECONDS = 20.0
TIMEOUT_GRACE_SECONDS = 10.0


class JobFailure(Exception):
    """Expected failure with a Spanish message for the team. Non-retryable unless said otherwise."""

    def __init__(self, message: str, *, retryable: bool = False) -> None:
        super().__init__(message)
        self.message = message
        self.retryable = retryable


class JobCancelled(Exception):
    pass


class JobContext:
    def __init__(self, job: dict[str, Any], db: Db, settings: Settings, workdir: Path) -> None:
        self.job = job
        self.db = db
        self.settings = settings
        self.workdir = workdir
        self.payload: dict[str, Any] = job.get("payload") or {}
        self.cancelled = threading.Event()
        self.cancel_reason = ""
        self._progress: tuple[int, str] | None = None
        self._lock = threading.Lock()
        self._beat = threading.Event()

    @property
    def id(self) -> str:
        return str(self.job["id"])

    def progress(self, pct: int, message: str) -> None:
        with self._lock:
            self._progress = (max(0, min(99, int(pct))), message)
        self._beat.set()
        log.info("job progress", extra={"job_id": self.id, "progress": pct, "detail": message})
        self.check()

    def take_progress(self) -> tuple[int | None, str | None]:
        with self._lock:
            value, self._progress = self._progress, None
        return value if value else (None, None)

    def cancel(self, reason: str) -> None:
        self.cancel_reason = reason
        self.cancelled.set()

    def check(self) -> None:
        if self.cancelled.is_set():
            raise JobCancelled(self.cancel_reason)

    def remaining_seconds(self) -> float:
        started = self.job.get("_started_monotonic", time.monotonic())
        return max(
            5.0, float(self.job.get("timeout_seconds") or 600) - (time.monotonic() - started)
        )

    def enqueue(self, job_type: str, payload: dict[str, Any], **columns: Any) -> str:
        row = self.db.insert("jobs", {"type": job_type, "payload": payload, **columns})
        log.info("job enqueued", extra={"job_id": row["id"], "type": job_type, "parent": self.id})
        return str(row["id"])


Handler = Callable[[JobContext], dict[str, Any]]


class Worker:
    def __init__(self, settings: Settings, db: Db, handlers: Mapping[str, Handler]) -> None:
        self.settings = settings
        self.db = db
        self.handlers = dict(handlers)
        self.stop = threading.Event()
        self.wake = threading.Event()
        self.poisoned = False

    @property
    def job_types(self) -> list[str]:
        wanted = self.settings.job_types or tuple(self.handlers)
        return [t for t in wanted if t in self.handlers]

    def claim(self) -> dict[str, Any] | None:
        rows = self.db.rpc(
            "claim_job", {"worker_id": self.settings.worker_id, "job_types": self.job_types}
        )
        if isinstance(rows, list):
            return rows[0] if rows else None
        return rows or None

    def run_once(self) -> bool:
        job = self.claim()
        if job is None:
            return False
        self.process(job)
        return True

    def run_forever(self) -> None:
        log.info(
            WAITING_MESSAGE, extra={"worker_id": self.settings.worker_id, "types": self.job_types}
        )
        while not self.stop.is_set() and not self.poisoned:
            try:
                if self.run_once():
                    continue
            except Exception:  # noqa: BLE001 - keep the loop alive on DB hiccups
                log.exception("claim failed; retrying after the poll interval")
            self.wake.wait(self.settings.poll_seconds)
            self.wake.clear()
        log.info("worker stopped", extra={"poisoned": self.poisoned})

    def _heartbeat(self, ctx: JobContext, done: threading.Event) -> None:
        interval = self.settings.heartbeat_seconds
        last = 0.0
        while not done.is_set():
            ctx._beat.wait(interval)
            ctx._beat.clear()
            if done.is_set():
                return
            if time.monotonic() - last < 1.0:
                time.sleep(1.0)
            pct, message = ctx.take_progress()
            try:
                alive = self.db.rpc(
                    "heartbeat_job",
                    {
                        "job_id": ctx.id,
                        "worker_id": self.settings.worker_id,
                        "job_progress": pct,
                        "job_message": message,
                    },
                )
            except Exception as exc:  # noqa: BLE001
                log.warning("heartbeat failed", extra={"job_id": ctx.id, "error": str(exc)})
                continue
            last = time.monotonic()
            if not alive:
                ctx.cancel("El job se canceló o lo tomó otro worker.")
                return

    def process(self, job: dict[str, Any]) -> None:
        job_type = str(job["type"])
        timeout = float(job.get("timeout_seconds") or 600)
        job["_started_monotonic"] = time.monotonic()
        started = time.monotonic()
        workdir = Path(tempfile.mkdtemp(prefix=f"job-{job['id']}-"))
        ctx = JobContext(job, self.db, self.settings, workdir)
        fields = {"job_id": ctx.id, "type": job_type, "attempt": job.get("attempts")}
        log.info("job started", extra=fields)

        outcome: dict[str, Any] = {}

        def target() -> None:
            try:
                handler = self.handlers.get(job_type)
                if handler is None:
                    raise JobFailure(f"Este worker no sabe ejecutar jobs de tipo {job_type}.")
                outcome["result"] = handler(ctx)
            except BaseException as exc:  # noqa: BLE001 - reported below
                outcome["error"] = exc

        done = threading.Event()
        beat = threading.Thread(target=self._heartbeat, args=(ctx, done), daemon=True)
        runner = threading.Thread(target=target, name=f"job-{ctx.id}", daemon=True)
        beat.start()
        runner.start()

        deadline = started + timeout
        stop_deadline: float | None = None
        forced: dict[str, Any] | None = None
        while runner.is_alive():
            runner.join(0.5)
            now = time.monotonic()
            if self.stop.is_set() and stop_deadline is None:
                stop_deadline = now + SHUTDOWN_GRACE_SECONDS
            if now >= deadline:
                ctx.cancel("timeout")
                forced = {
                    "error": JobFailure(
                        f"El job superó su límite de {timeout:.0f} s.", retryable=True
                    )
                }
                break
            if stop_deadline is not None and now >= stop_deadline:
                ctx.cancel("shutdown")
                forced = {
                    "error": JobFailure(
                        "El worker se detuvo; el job se reintentará.", retryable=True
                    )
                }
                break

        if runner.is_alive():
            runner.join(TIMEOUT_GRACE_SECONDS)
            if runner.is_alive():
                log.error("job thread did not stop; restarting the worker", extra=fields)
                self.poisoned = True
        done.set()
        ctx._beat.set()
        elapsed = round(time.monotonic() - started, 2)
        self._finish(ctx, forced or dict(outcome), {**fields, "seconds": elapsed})
        shutil.rmtree(workdir, ignore_errors=True)

    def _finish(self, ctx: JobContext, outcome: dict[str, Any], fields: dict[str, Any]) -> None:
        error = outcome.get("error")
        wid = self.settings.worker_id
        try:
            if error is None:
                self.db.rpc(
                    "complete_job",
                    {"job_id": ctx.id, "worker_id": wid, "job_result": outcome.get("result") or {}},
                )
                log.info("job done", extra=fields)
                return
            if isinstance(error, JobCancelled):
                # Canceled by the team or reclaimed by another worker: the row is no longer ours.
                log.warning("job cancelled", extra={**fields, "reason": str(error)})
                return
            if isinstance(error, JobFailure):
                message, retryable = error.message, error.retryable
            else:
                message = (
                    f"Error interno del worker ({type(error).__name__}: {error}). Se reintentará."
                )
                retryable = True
                log.error(
                    "job crashed", extra=fields, exc_info=(type(error), error, error.__traceback__)
                )
            status = self.db.rpc(
                "fail_job",
                {"job_id": ctx.id, "worker_id": wid, "job_error": message, "retryable": retryable},
            )
            log.warning(
                "job failed",
                extra={**fields, "error": message, "retryable": retryable, "status": status},
            )
        except Exception:  # noqa: BLE001
            log.exception("could not report the job outcome", extra=fields)
