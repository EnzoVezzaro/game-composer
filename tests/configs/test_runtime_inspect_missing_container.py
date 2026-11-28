from __future__ import annotations

import subprocess

from gamecomposer import runtime


def test_inspect_skips_kiri_inspect_when_container_is_absent(monkeypatch):
    commands = []

    def fake_run(base, *args, **kwargs):
        commands.append(args)
        assert kwargs["check"] is False
        if args[:2] == ("ps", "--all"):
            return subprocess.CompletedProcess(args, 0, "another-container\n", "")
        raise AssertionError("inspect must not run for an absent container")

    monkeypatch.setattr(runtime, "_run", fake_run)

    assert runtime._inspect(("kiri",), "gc-new-project-nes") is None
    assert commands == [("ps", "--all", "--format", "{{.Names}}")]


def test_inspect_uses_kiri_inspect_when_container_exists(monkeypatch):
    commands = []
    payload = '{"Id":"container-id","State":{"Status":"running"}}'

    def fake_run(base, *args, **kwargs):
        commands.append(args)
        assert kwargs["check"] is False
        if args[:2] == ("ps", "--all"):
            return subprocess.CompletedProcess(args, 0, "gc-existing-nes\n", "")
        if args[:1] == ("inspect",):
            return subprocess.CompletedProcess(args, 0, payload, "")
        raise AssertionError(f"unexpected Kiri command: {args}")

    monkeypatch.setattr(runtime, "_run", fake_run)

    assert runtime._inspect(("kiri",), "gc-existing-nes") == {
        "Id": "container-id",
        "State": {"Status": "running"},
    }
    assert commands == [
        ("ps", "--all", "--format", "{{.Names}}"),
        ("inspect", "--format", "json", "gc-existing-nes"),
    ]
