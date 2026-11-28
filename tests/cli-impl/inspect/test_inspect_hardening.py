"""IMPL-7: mock-only hardening tests for ``runtime._inspect``.

No Kiri CLI is invoked and no daemon is contacted: ``runtime._run`` and
``runtime.time.sleep`` are replaced with in-memory fakes. No container action,
restart, network call, push or merge.
"""

from __future__ import annotations

import subprocess

import pytest

from gamecomposer import runtime


CONTAINER = "gc-impl7-nes"


def _result(code: int = 0, stdout: str = "", stderr: str = "") -> subprocess.CompletedProcess[str]:
    return subprocess.CompletedProcess(("kiri",), code, stdout, stderr)


def test_inspect_uses_container_inspect_form_and_maps_not_found_to_absent(monkeypatch):
    """The baddf2b form is kept and a missing container is not retried."""
    commands = []

    def fake_run(base, *args, **kwargs):
        commands.append(args)
        assert kwargs["check"] is False
        return _result(1, "", "Error response from daemon: No such container")

    monkeypatch.setattr(runtime, "_run", fake_run)
    monkeypatch.setattr(runtime.time, "sleep", lambda _: pytest.fail("not found must not sleep"))

    assert runtime._inspect(("kiri",), CONTAINER) is None
    assert commands == [("container", "inspect", "--format", "json", CONTAINER)]
    assert not any(args[0] == "inspect" for args in commands)


@pytest.mark.parametrize(
    "busy",
    [
        "Error response from daemon: daemon is busy",
        "server is busy, try again later",
        "gaming engine is temporarily unavailable",
        "backend busy: too many open connections",
    ],
)
def test_inspect_retries_transient_busy_then_succeeds(monkeypatch, busy):
    """Transient busy answers are retried with bounded backoff until success."""
    payload = '{"Id":"abc","State":{"Status":"running"}}'
    responses = iter([_result(1, "", busy), _result(1, "", busy), _result(0, payload, "")])
    commands = []
    sleeps = []

    def fake_run(base, *args, **kwargs):
        commands.append(args)
        return next(responses)

    monkeypatch.setattr(runtime, "_run", fake_run)
    monkeypatch.setattr(runtime.time, "sleep", sleeps.append)

    assert runtime._inspect(("kiri",), CONTAINER) == {"Id": "abc", "State": {"Status": "running"}}
    assert len(commands) == 3
    assert all(args[:2] == ("container", "inspect") for args in commands)
    assert sleeps == list(runtime._INSPECT_BACKOFF_SECONDS[:2])


def test_inspect_exhausts_bounded_retries_and_raises_clearly(monkeypatch):
    """A daemon that stays busy fails loudly after a bounded number of tries."""
    calls = []
    sleeps = []

    def fake_run(base, *args, **kwargs):
        calls.append(args)
        return _result(1, "", "Error response from daemon: daemon is busy")

    monkeypatch.setattr(runtime, "_run", fake_run)
    monkeypatch.setattr(runtime.time, "sleep", sleeps.append)

    with pytest.raises(runtime.RuntimeError_, match="busy") as exc:
        runtime._inspect(("kiri",), CONTAINER)

    message = str(exc.value)
    assert CONTAINER in message
    assert str(runtime._INSPECT_ATTEMPTS) in message
    assert "daemon is busy" in message
    assert len(calls) == runtime._INSPECT_ATTEMPTS
    assert sleeps == list(runtime._INSPECT_BACKOFF_SECONDS)
    assert all(args[:2] == ("container", "inspect") for args in calls)


def test_inspect_does_not_retry_non_busy_errors(monkeypatch):
    """Unrelated failures keep the original absent-mapping without retrying."""
    calls = []

    def fake_run(base, *args, **kwargs):
        calls.append(args)
        return _result(1, "", "permission denied")

    monkeypatch.setattr(runtime, "_run", fake_run)
    monkeypatch.setattr(runtime.time, "sleep", lambda _: pytest.fail("non-busy error must not sleep"))

    assert runtime._inspect(("kiri",), CONTAINER) is None
    assert len(calls) == 1


def test_inspect_malformed_payload_raises_without_retry(monkeypatch):
    """A successful command with unparseable JSON is a clear failure, not a retry."""
    calls = []

    def fake_run(base, *args, **kwargs):
        calls.append(args)
        return _result(0, "not-json", "")

    monkeypatch.setattr(runtime, "_run", fake_run)
    monkeypatch.setattr(runtime.time, "sleep", lambda _: pytest.fail("parse error must not sleep"))

    with pytest.raises(runtime.RuntimeError_, match="could not read Kiri state"):
        runtime._inspect(("kiri",), CONTAINER)
    assert len(calls) == 1
