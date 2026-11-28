from __future__ import annotations

import subprocess

from gamecomposer import runtime


def test_inspect_returns_absent_for_missing_kiri_container(monkeypatch):
    commands = []

    def fake_run(base, *args, **kwargs):
        commands.append(args)
        assert kwargs["check"] is False
        assert args[:2] == ("container", "inspect")
        return subprocess.CompletedProcess(args, 1, "", "Error response from daemon: No such container")

    monkeypatch.setattr(runtime, "_run", fake_run)

    assert runtime._inspect(("kiri",), "gc-new-project-nes") is None
    assert commands == [("container", "inspect", "--format", "json", "gc-new-project-nes")]


def test_inspect_uses_container_inspect_when_container_exists(monkeypatch):
    commands = []
    payload = '{"Id":"container-id","State":{"Status":"running"}}'

    def fake_run(base, *args, **kwargs):
        commands.append(args)
        assert kwargs["check"] is False
        if args[:2] == ("container", "inspect"):
            return subprocess.CompletedProcess(args, 0, payload, "")
        raise AssertionError(f"unexpected Kiri command: {args}")

    monkeypatch.setattr(runtime, "_run", fake_run)

    assert runtime._inspect(("kiri",), "gc-existing-nes") == {
        "Id": "container-id",
        "State": {"Status": "running"},
    }
    assert commands == [
        ("container", "inspect", "--format", "json", "gc-existing-nes"),
    ]
