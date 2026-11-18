"""In-memory stand-in for Supabase (PostgREST + RPC + Storage) used by the job tests."""

from __future__ import annotations

import copy
import re
import threading
import uuid
from pathlib import Path
from typing import Any

from printworker.config import Settings

EMBED = re.compile(r"(\w+)\(([^)]*)\)")


def settings(**kw: Any) -> Settings:
    base: dict[str, Any] = {
        "supabase_url": "http://fake",
        "service_role_key": "fake",
        "worker_id": "test-worker",
        "poll_seconds": 0.05,
        "heartbeat_seconds": 0.05,
        "realtime": False,
        "profiles_dir": Path(__file__).resolve().parents[1] / "profiles",
    }
    base.update(kw)
    return Settings(**base)


def _match(row: dict[str, Any], key: str, cond: str) -> bool:
    op, _, value = cond.partition(".")
    actual = row.get(key)
    if op == "eq":
        return str(actual) == value or (isinstance(actual, bool) and str(actual).lower() == value)
    if op == "neq":
        return str(actual) != value
    if op == "is":
        return {"null": actual is None, "true": actual is True, "false": actual is False}[value]
    raise AssertionError(f"filter {cond} not supported by FakeDb")


class FakeDb:
    def __init__(self) -> None:
        self.tables: dict[str, list[dict[str, Any]]] = {}
        self.storage: dict[tuple[str, str], bytes] = {}
        self.calls: list[tuple[str, dict[str, Any]]] = []
        self.lock = threading.Lock()
        self.heartbeat_alive = True

    # -- tables ---------------------------------------------------------------------------------

    def add(self, table: str, **row: Any) -> dict[str, Any]:
        row.setdefault("id", str(uuid.uuid4()))
        self.tables.setdefault(table, []).append(row)
        return row

    def row(self, table: str, row_id: str) -> dict[str, Any]:
        return next(r for r in self.tables.get(table, []) if str(r["id"]) == str(row_id))

    def select(self, table: str, query: dict[str, str]) -> list[dict[str, Any]]:
        query = dict(query)
        sel = query.pop("select", "*")
        rows = [
            r for r in self.tables.get(table, []) if all(_match(r, k, v) for k, v in query.items())
        ]
        out = []
        for r in rows:
            r = copy.deepcopy(r)
            for name, _cols in EMBED.findall(sel):
                fk = r.get(f"{name[:-1]}_id") or r.get(f"{name}_id")
                target = [x for x in self.tables.get(name, []) if str(x["id"]) == str(fk)]
                r[name] = copy.deepcopy(target[0]) if target else None
            out.append(r)
        return out

    def insert(
        self, table: str, row: dict[str, Any], *, on_conflict: str | None = None
    ) -> dict[str, Any]:
        with self.lock:
            rows = self.tables.setdefault(table, [])
            if on_conflict:
                for existing in rows:
                    if existing.get(on_conflict) == row.get(on_conflict):
                        existing.update(copy.deepcopy(row))
                        return copy.deepcopy(existing)
            new = {"id": str(uuid.uuid4()), **copy.deepcopy(row)}
            if table == "jobs":
                new.setdefault("status", "queued")
                new.setdefault("attempts", 0)
                new.setdefault("max_attempts", 3)
                new.setdefault("timeout_seconds", 600)
            rows.append(new)
            return copy.deepcopy(new)

    def update(
        self, table: str, match: dict[str, str], values: dict[str, Any]
    ) -> list[dict[str, Any]]:
        out = []
        for r in self.tables.get(table, []):
            if all(_match(r, k, v) for k, v in match.items()):
                r.update(copy.deepcopy(values))
                out.append(copy.deepcopy(r))
        return out

    # -- storage --------------------------------------------------------------------------------

    def download(self, bucket: str, path: str) -> bytes:
        try:
            return self.storage[(bucket, path)]
        except KeyError as exc:
            raise FileNotFoundError(f"{bucket}/{path}") from exc

    def upload(self, bucket: str, path: str, data: bytes, content_type: str) -> str:
        self.storage[(bucket, path)] = data
        return path

    # -- job RPCs (same semantics as supabase/migrations/20261117000005_lab.sql) ---------------

    def rpc(self, fn: str, args: dict[str, Any]) -> Any:
        self.calls.append((fn, args))
        jobs = self.tables.setdefault("jobs", [])
        with self.lock:
            if fn == "claim_job":
                for j in jobs:
                    if (
                        j["status"] == "queued"
                        and j["type"] in args["job_types"]
                        and j["attempts"] < j["max_attempts"]
                    ):
                        j.update(
                            status="running",
                            attempts=j["attempts"] + 1,
                            locked_by=args["worker_id"],
                        )
                        return [copy.deepcopy(j)]
                return []
            job = next((j for j in jobs if j["id"] == args["job_id"]), None)
            if fn == "heartbeat_job":
                if job and self.heartbeat_alive:
                    job.update(
                        progress=args["job_progress"] or job.get("progress"),
                        message=args["job_message"],
                    )
                    return True
                return None
            if fn == "complete_job":
                assert job is not None
                job.update(status="done", result=args["job_result"])
                return True
            if fn == "fail_job":
                assert job is not None
                retry = args["retryable"] and job["attempts"] < job["max_attempts"]
                job.update(
                    status="queued" if retry else "failed", error=args["job_error"], locked_by=None
                )
                return job["status"]
        raise AssertionError(f"rpc {fn} not supported by FakeDb")

    def rpc_names(self) -> list[str]:
        return [name for name, _ in self.calls]
