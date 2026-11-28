"""GC-161 code-side regression: total wall-clock deadline for URL sources.

Mock-only: no network, no Kiri, no daemon. `urllib`'s timeout is per-socket, so
a server that returns a small chunk just inside that timeout can keep
`_source_path`'s read loop alive indefinitely; these tests pin the overall
deadline that bounds it.
"""

from __future__ import annotations

import hashlib
from pathlib import Path

import pytest

from gamecomposer import runtime


_URL = "https://example.invalid/assets/game.nes"


class _Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def monotonic(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


class _Response:
    def __init__(self, clock: _Clock, *, step: float, payload: bytes, chunk: int = 1024):
        self.clock = clock
        self.step = step
        self.payload = payload
        self.chunk = chunk
        self.offset = 0
        self.reads = 0

    def __enter__(self):
        return self

    def __exit__(self, *_exc):
        return False

    def read(self, size: int) -> bytes:
        self.reads += 1
        self.clock.advance(self.step)
        data = self.payload[self.offset : self.offset + min(size, self.chunk)]
        self.offset += len(data)
        return data


def _source(digest: str, max_bytes: int = 1024 * 1024) -> dict:
    return {"url": _URL, "sha256": digest, "maxBytes": max_bytes}


def test_slow_trickle_fires_total_deadline(monkeypatch, tmp_path: Path):
    """Nine-second trickles stay inside urllib's 30s socket timeout but exceed 30s total."""
    clock = _Clock()
    response = _Response(clock, step=9.0, payload=b"x" * (1024 * 16))
    calls = []

    def fake_urlopen(request, timeout=None):
        calls.append((request.full_url, timeout))
        return response

    monkeypatch.setattr(runtime, "time", clock)
    monkeypatch.setattr(runtime.urllib.request, "urlopen", fake_urlopen)

    with pytest.raises(runtime.RuntimeError_, match="exceeded 30s total deadline"):
        runtime._source_path(tmp_path, _source("0" * 64), tmp_path / "cache")

    assert calls == [(_URL, runtime._SOURCE_DOWNLOAD_DEADLINE)]
    assert response.reads <= 4  # bounded by the deadline, not by socket timeouts
    destination = tmp_path / "cache" / ("0" * 64) / "game.nes"
    assert not destination.exists()
    assert not list(destination.parent.glob(".download-*"))  # temp file cleaned up


def test_download_within_deadline_verifies_and_caches(monkeypatch, tmp_path: Path):
    """A normal download still verifies SHA-256, caches, and reuses without network."""
    clock = _Clock()
    payload = b"rom bytes" * 64
    digest = hashlib.sha256(payload).hexdigest()
    response = _Response(clock, step=0.5, payload=payload, chunk=len(payload) // 2)
    calls = []

    def fake_urlopen(request, timeout=None):
        calls.append((request.full_url, timeout))
        return response

    monkeypatch.setattr(runtime, "time", clock)
    monkeypatch.setattr(runtime.urllib.request, "urlopen", fake_urlopen)

    source = _source(digest)
    first = runtime._source_path(tmp_path, source, tmp_path / "cache")
    assert first.read_bytes() == payload
    assert calls == [(_URL, runtime._SOURCE_DOWNLOAD_DEADLINE)]

    second = runtime._source_path(tmp_path, source, tmp_path / "cache")
    assert second == first
    assert len(calls) == 1  # cache hit: no second download
