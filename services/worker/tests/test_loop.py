import threading
import time

from fakes import FakeDb, settings
from printworker.loop import JobContext, JobFailure, Worker


def make(handlers, **job):
    db = FakeDb()
    fields = {
        "type": "render",
        "status": "queued",
        "attempts": 0,
        "max_attempts": 3,
        "timeout_seconds": 30,
        "payload": {},
    }
    row = db.add("jobs", **{**fields, **job})
    return db, Worker(settings(), db, handlers), row


def test_success_completes_with_the_result_and_beats() -> None:
    def handler(ctx: JobContext):
        ctx.progress(40, "Renderizando")
        time.sleep(0.3)
        return {"ok": True}

    db, worker, job = make({"render": handler})
    assert worker.run_once() is True
    assert db.row("jobs", job["id"])["status"] == "done"
    assert db.row("jobs", job["id"])["result"] == {"ok": True}
    assert "heartbeat_job" in db.rpc_names()


def test_nothing_to_claim_returns_false() -> None:
    db, worker, _ = make({"slice": lambda ctx: {}})
    assert worker.run_once() is False
    assert db.calls[0][1]["job_types"] == ["slice"]


def test_job_failure_is_not_retried_unless_marked() -> None:
    def handler(ctx):
        raise JobFailure("El texto mide 4 mm de alto; el mínimo para este modelo es 6 mm.")

    db, worker, job = make({"render": handler})
    worker.run_once()
    row = db.row("jobs", job["id"])
    assert row["status"] == "failed"
    assert row["error"].startswith("El texto mide 4 mm")
    assert db.calls[-1] == (
        "fail_job",
        {
            "job_id": job["id"],
            "worker_id": "test-worker",
            "job_error": row["error"],
            "retryable": False,
        },
    )


def test_crash_is_retried_until_max_attempts() -> None:
    def handler(ctx):
        raise ZeroDivisionError("boom")

    db, worker, job = make(
        {"render": handler},
    )
    for expected in ("queued", "queued", "failed"):
        worker.run_once()
        assert db.row("jobs", job["id"])["status"] == expected
    assert "Error interno del worker (ZeroDivisionError" in db.row("jobs", job["id"])["error"]
    assert db.row("jobs", job["id"])["attempts"] == 3


def test_timeout_fails_retryable_and_stops_the_handler() -> None:
    stopped = threading.Event()

    def handler(ctx):
        try:
            while True:
                ctx.check()
                time.sleep(0.05)
        finally:
            stopped.set()

    db, worker, job = make({"render": handler}, timeout_seconds=1)
    started = time.monotonic()
    worker.run_once()
    assert time.monotonic() - started < 4
    row = db.row("jobs", job["id"])
    assert row["status"] == "queued"
    assert "límite de 1 s" in row["error"]
    assert stopped.wait(2)
    assert worker.poisoned is False


def test_lost_heartbeat_cancels_without_reporting() -> None:
    def handler(ctx):
        for _ in range(100):
            ctx.progress(10, "trabajando")
            time.sleep(0.05)
        return {}

    db, worker, job = make({"render": handler})
    db.heartbeat_alive = False
    worker.run_once()
    assert db.row("jobs", job["id"])["status"] == "running"
    assert "complete_job" not in db.rpc_names()
    assert "fail_job" not in db.rpc_names()


def test_enqueue_inserts_a_child_job() -> None:
    def handler(ctx):
        return {"child": ctx.enqueue("slice", {"model_version_id": "v1"}, model_version_id="v1")}

    db, worker, job = make({"render": handler})
    worker.run_once()
    child = db.row("jobs", db.row("jobs", job["id"])["result"]["child"])
    assert child["type"] == "slice" and child["status"] == "queued"


def test_run_forever_stops_on_signal_flag() -> None:
    db, worker, _ = make({"slice": lambda ctx: {}})
    t = threading.Thread(target=worker.run_forever)
    t.start()
    time.sleep(0.2)
    worker.stop.set()
    worker.wake.set()
    t.join(2)
    assert not t.is_alive()
