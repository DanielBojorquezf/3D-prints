from printworker.cli import WAITING_MESSAGE


def test_waiting_message_is_the_startup_log() -> None:
    assert WAITING_MESSAGE == "worker waiting for jobs"
