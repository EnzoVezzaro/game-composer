"""Mock-based readiness gate tests: no Kiri, no containers, no real sockets."""

from __future__ import annotations

import io
import itertools
import urllib.error
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from gamecomposer import runtime
from gamecomposer.runtime import RuntimeError_

URL = "http://127.0.0.1:43210/"
NAME = "nes"


class FakeClock:
    """Advances a fixed amount on every monotonic() read."""

    def __init__(self, step: float = 0.5) -> None:
        self.now = 0.0
        self.step = step
        self.reads = 0

    def monotonic(self) -> float:
        value = self.now
        self.now += self.step
        self.reads += 1
        return value


def response_context(status: int, body: bytes = b"") -> MagicMock:
    """Build a mocked HTTP response wrapped in a mocked ``with`` context."""
    response = MagicMock(name=f"response-{status}")
    response.status = status
    response.read.return_value = body
    context = MagicMock(name="opened")
    context.__enter__.return_value = response
    return context


@pytest.fixture
def harness(monkeypatch):
    """Patch clock, sleep and opener; return (clock, sleeps, opener)."""
    clock = FakeClock()
    sleeps: list[float] = []
    opener = MagicMock(name="opener")

    monkeypatch.setattr(runtime, "time", SimpleNamespace(monotonic=clock.monotonic, sleep=sleeps.append))
    monkeypatch.setattr(
        runtime,
        "urllib",
        SimpleNamespace(
            request=SimpleNamespace(build_opener=lambda *_args, **_kwargs: opener),
            error=urllib.error,
        ),
    )
    return clock, sleeps, opener


def open_timeouts(opener: MagicMock) -> list[float]:
    return [call.kwargs["timeout"] for call in opener.open.call_args_list]


def test_two_consecutive_successes_return(harness):
    _clock, sleeps, opener = harness
    opener.open.side_effect = [response_context(200), response_context(204)]

    runtime._wait_for_player(URL, NAME)

    assert opener.open.call_count == 2
    assert all(0 < timeout <= 1.0 for timeout in open_timeouts(opener))
    assert len(sleeps) == 1  # exactly one sleep between the two successes
    assert sleeps[0] >= 0.3  # real-server readiness test needs visible pacing
    assert sleeps[0] <= 2 * runtime._PLAYER_READY_INTERVAL


def test_non_success_resets_consecutive_count(harness):
    _clock, _sleeps, opener = harness
    opener.open.side_effect = [
        response_context(200),
        response_context(503, b"warming up"),
        response_context(200),
        response_context(200),
    ]

    runtime._wait_for_player(URL, NAME)

    assert opener.open.call_count == 4


def test_timeout_reports_exact_last_http_status_and_body(harness):
    _clock, _sleeps, opener = harness
    last = response_context(503, b"maintenance: database unavailable")
    opener.open.side_effect = lambda *_args, **_kwargs: last

    with pytest.raises(RuntimeError_) as exc_info:
        runtime._wait_for_player(URL, NAME)

    message = str(exc_info.value)
    assert "503" in message
    assert "maintenance: database unavailable" in message
    assert message.startswith(f"service '{NAME}' did not become ready at {URL}:")
    assert opener.open.call_count > 1  # finite, bounded number of attempts
    assert all(0 < timeout <= 1.0 for timeout in open_timeouts(opener))


def test_timeout_reports_http_error_status_and_body(harness):
    _clock, _sleeps, opener = harness

    def fail(*_args, **_kwargs):
        raise urllib.error.HTTPError(
            URL, 502, "Bad Gateway", {}, io.BytesIO(b"upstream failed: code E42")
        )

    opener.open.side_effect = fail

    with pytest.raises(RuntimeError_) as exc_info:
        runtime._wait_for_player(URL, NAME)

    message = str(exc_info.value)
    assert "502" in message
    assert "upstream failed: code E42" in message


def test_timeout_with_transport_error_reports_last_error(harness):
    _clock, _sleeps, opener = harness
    def fail(*_args, **_kwargs):
        raise urllib.error.URLError("connection refused")

    opener.open.side_effect = fail

    with pytest.raises(RuntimeError_) as exc_info:
        runtime._wait_for_player(URL, NAME)

    assert "connection refused" in str(exc_info.value)
    assert "no HTTP response received" in str(exc_info.value)


def test_transport_error_keeps_last_http_status_and_body(harness):
    _clock, _sleeps, opener = harness
    failure = response_context(500, b"boot failed: missing core")
    calls = 0

    def alternate(*_args, **_kwargs):
        nonlocal calls
        calls += 1
        if calls == 1:
            return failure
        raise urllib.error.URLError("connection reset")

    opener.open.side_effect = alternate

    with pytest.raises(RuntimeError_) as exc_info:
        runtime._wait_for_player(URL, NAME)

    message = str(exc_info.value)
    assert "500" in message
    assert "boot failed: missing core" in message
    assert "connection reset" in message


def test_never_blocks_forever_on_flapping_player(harness):
    clock, sleeps, opener = harness
    responses = itertools.cycle((response_context(200), response_context(503, b"flap")))
    opener.open.side_effect = lambda *_args, **_kwargs: next(responses)

    with pytest.raises(RuntimeError_) as exc_info:
        runtime._wait_for_player(URL, NAME)

    assert "flap" in str(exc_info.value)
    # Two consecutive successes are never reached, but the loop still ends
    # inside the fixed 30s budget instead of hanging `up`.
    assert clock.now <= runtime._PLAYER_READY_TIMEOUT + clock.step
    # The final attempt hits the deadline and raises before another sleep.
    assert len(sleeps) == opener.open.call_count - 1
    assert all(0 < delay <= 2 * runtime._PLAYER_READY_INTERVAL for delay in sleeps)


def test_attempt_timeout_never_exceeds_remaining_budget(monkeypatch):
    clock = FakeClock(step=29.5)
    sleeps: list[float] = []
    opener = MagicMock(name="opener")
    opener.open.side_effect = lambda *_args, **_kwargs: response_context(503, b"slow")

    monkeypatch.setattr(runtime, "time", SimpleNamespace(monotonic=clock.monotonic, sleep=sleeps.append))
    monkeypatch.setattr(
        runtime,
        "urllib",
        SimpleNamespace(
            request=SimpleNamespace(build_opener=lambda *_args, **_kwargs: opener),
            error=urllib.error,
        ),
    )

    with pytest.raises(RuntimeError_):
        runtime._wait_for_player(URL, NAME)

    timeouts = open_timeouts(opener)
    assert timeouts == [0.5]
    assert 0 < timeouts[0] <= 1.0
    assert clock.now > runtime._PLAYER_READY_TIMEOUT  # deadline was reached


def test_diagnostic_body_read_is_bounded(harness):
    _clock, _sleeps, opener = harness
    last = response_context(500, b"verbose failure")
    opener.open.side_effect = lambda *_args, **_kwargs: last

    with pytest.raises(RuntimeError_):
        runtime._wait_for_player(URL, NAME)

    assert last.__enter__.return_value.read.call_args.args == (8192,)


def test_best_effort_unreachable_url_returns_quietly(harness):
    clock, _sleeps, opener = harness

    def fail(*_args, **_kwargs):
        raise urllib.error.URLError("connection refused")

    opener.open.side_effect = fail

    assert runtime._wait_for_player(URL, NAME, best_effort=True) is None
    assert opener.open.call_count > 1
    assert clock.now <= 2.0 + clock.step  # bounded liveness probe, not 30s


def test_best_effort_reachable_url_promotes_to_strict_wait(harness):
    clock, sleeps, opener = harness
    opener.open.side_effect = [
        response_context(503, b"warming up"),
        response_context(200),
        response_context(200),
    ]

    runtime._wait_for_player(URL, NAME, best_effort=True)

    assert opener.open.call_count == 3
    assert clock.now > 2.0  # continued past the probe budget
    assert any(delay >= 0.3 for delay in sleeps)  # confirmation gap still applies
