"""GC-161 code-side regression: where `gamecompose up` actually fails.

Mock-only. No Kiri CLI, no daemon, no network, no container action. The fake
`subprocess.run` below records the exact argv/timeout sequence that
`runtime._run_service` emits for a service with a local `path` source, which is
structurally identical to the shipped URL-source manifest after source
resolution (the only differences are the mount source paths and the project
id in the container name).
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import pytest

from gamecomposer import runtime


_SERVICE_NAME = "nes"
_PROJECT_ID = "evidence161"


def _service(root: Path) -> dict:
    """A minimal but schema-shaped service with local sources (no downloads)."""
    assets = root / "assets"
    assets.mkdir(parents=True, exist_ok=True)
    (assets / "jsnes.min.js").write_text("emulator fixture", encoding="utf-8")
    (assets / "game.nes").write_bytes(b"rom fixture")
    return {
        "console": {"platform": "nes", "model": "NES-compatible"},
        "environment": {
            "os": "linux",
            "distribution": "alpine",
            "build": "./image",
            "command": ["/usr/bin/env"],
            "args": [],
            "workingDir": "/gamecomposer",
            "env": {},
        },
        "emulator": {
            "source": {"path": "./assets/jsnes.min.js"},
            "executable": "/usr/local/bin/python",
            "args": ["/opt/player/serve.py", "{game}"],
        },
        "game": {
            "title": "fixture",
            "platform": "nes",
            "source": {"path": "./assets/game.nes"},
        },
        "controls": {"gamepads": 1, "mapping": {}},
        "resources": {"cpus": 1, "memory": "256MiB"},
        "storage": {"saves": "./data/saves", "writable": "./data/user"},
        "network": {"mode": "bridge"},
        "outputs": {"video": "browser-local", "audio": "browser-local", "port": 8080},
        "lifecycle": {"restart": "never", "stopGraceSeconds": 3},
    }


def _inspect_payload(port: int = 43210) -> str:
    return json.dumps(
        [
            {
                "Config": {"Labels": {}},
                "NetworkSettings": {
                    "Ports": {"8080/tcp": [{"HostIp": "127.0.0.1", "HostPort": str(port)}]}
                },
                "State": {"Status": "running"},
            }
        ]
    )


class _FakeKiri:
    """Records Kiri argv and answers the read commands; never touches a daemon."""

    def __init__(self, *, fail_create: bool = False):
        self.calls: list[tuple[tuple[str, ...], dict]] = []
        self.fail_create = fail_create
        self.inspections = 0

    def __call__(self, argv, **kwargs):
        self.calls.append((tuple(argv), kwargs))
        args = tuple(argv[1:])  # argv[0] is the kiri base path
        if args[:2] == ("image", "inspect"):
            return subprocess.CompletedProcess(argv, 0, "[]", "")
        if args[:2] == ("container", "inspect"):
            self.inspections += 1
            if self.inspections == 1:
                return subprocess.CompletedProcess(argv, 1, "", "No such container")
            return subprocess.CompletedProcess(argv, 0, _inspect_payload(), "")
        if args[0] == "run":
            if self.fail_create:
                raise subprocess.TimeoutExpired(argv, kwargs.get("timeout"))
            return subprocess.CompletedProcess(argv, 0, "container-id\n", "")
        raise AssertionError(f"unexpected Kiri command: {args}")

    def commands(self) -> list[tuple[str, ...]]:
        return [argv[1:] for argv, _ in self.calls]  # drop the kiri base path

    def create_call(self) -> tuple[tuple[str, ...], dict]:
        return next(call for call in self.calls if call[0][1] == "run")


@pytest.fixture
def project(tmp_path: Path):
    image = tmp_path / "image"
    image.mkdir(exist_ok=True)
    (image / "Dockerfile").write_text("FROM scratch\n")
    return tmp_path, _service(tmp_path)


def test_inspect_uses_container_inspect_and_maps_missing_to_absent(monkeypatch):
    """The top-level `inspect` form hangs for missing names; `container inspect` does not."""
    commands = []

    def fake_run(base, *args, **kwargs):
        commands.append(args)
        assert kwargs["check"] is False
        return subprocess.CompletedProcess(args, 1, "", "Error response from daemon: No such container")

    monkeypatch.setattr(runtime, "_run", fake_run)

    assert runtime._inspect(("kiri",), "gc-evidence161-nes") is None
    assert commands == [("container", "inspect", "--format", "json", "gc-evidence161-nes")]
    assert not any(args[0] == "inspect" for args in commands)


def test_up_failure_point_is_create_not_build_or_inspect(monkeypatch, project):
    """A wedged POST /containers/create fails at `kiri run --detach`, after build/inspect."""
    root, service = project
    fake = _FakeKiri(fail_create=True)
    monkeypatch.setattr(runtime.subprocess, "run", fake)

    with pytest.raises(runtime.RuntimeError_, match="Kiri command timed out: run --detach"):
        runtime._run_service(
            ("kiri",), root, root / "cache", _PROJECT_ID, _SERVICE_NAME, service
        )

    commands = fake.commands()
    assert commands[0][:2] == ("container", "inspect")  # fresh-container check -> absent
    assert commands[1][:2] == ("image", "inspect")  # build decided next
    assert commands[2][:2] == ("run", "--detach")  # the call that hangs
    assert commands == commands[:3]  # no start/logs/publish/wait after the hang
    assert not any(cmd[0] in {"build", "start", "logs", "inspect"} for cmd in commands)

    _, kwargs = fake.create_call()
    assert kwargs["timeout"] == runtime._CREATE_TIMEOUT
    assert runtime._CREATE_TIMEOUT < 180  # below the observed external timeout budget


def test_up_success_path_passes_bounded_create_timeout(monkeypatch, project):
    """The same argv completes normally when the daemon answers, with a bounded create."""
    root, service = project
    fake = _FakeKiri()
    monkeypatch.setattr(runtime.subprocess, "run", fake)
    # Readiness is strict on the product path; the fake daemon serves no HTTP,
    # so record the readiness call instead of contacting a dead port.
    waited = []
    monkeypatch.setattr(runtime, "_wait_for_player", lambda url, name, *a, **k: waited.append(url))

    result = runtime._run_service(
        ("kiri",), root, root / "cache", _PROJECT_ID, _SERVICE_NAME, service
    )

    assert result == f"{_SERVICE_NAME}: started http://127.0.0.1:43210/"
    assert waited == ["http://127.0.0.1:43210/"]
    create, kwargs = fake.create_call()
    assert create[1:4] == ("run", "--detach", "--init")
    assert "--publish" in create and "127.0.0.1::8080" in create
    assert kwargs["timeout"] == runtime._CREATE_TIMEOUT
    assert not any(cmd[0] == "inspect" for cmd in fake.commands())
