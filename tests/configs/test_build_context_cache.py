"""F4 regression: a cached image is reused only when built from the same context."""

from __future__ import annotations

import subprocess
from pathlib import Path

from gamecomposer import runtime


def _context(root: Path, player: str) -> Path:
    image = root / "image"
    image.mkdir(exist_ok=True)
    (image / "Dockerfile").write_text("FROM scratch\nCOPY player.html /opt/player/\n")
    (image / "player.html").write_text(player)
    return image


def _fake(present: set, calls: list):
    def run(base, *args, **kwargs):
        calls.append(args)
        if args[:2] == ("image", "inspect"):
            return subprocess.CompletedProcess(args, 0 if args[2] in present else 1, "", "")
        return subprocess.CompletedProcess(args, 0, "", "")
    return run


def _tag(context: Path) -> str:
    return f"gamecomposer-proj-nes:ctx-{runtime._build_context_digest(context)[:16]}"


def test_digest_changes_when_any_context_file_changes(tmp_path):
    context = _context(tmp_path, "<p>old</p>")
    before = runtime._build_context_digest(context)
    (context / "player.html").write_text("<p>new</p>")
    assert runtime._build_context_digest(context) != before


def test_digest_ignores_runtime_cache_directory(tmp_path):
    context = _context(tmp_path, "<p>same</p>")
    before = runtime._build_context_digest(context)
    (context / ".gamecomposer").mkdir()
    (context / ".gamecomposer" / "cache.bin").write_bytes(b"x")
    assert runtime._build_context_digest(context) == before


def test_matching_context_tag_reuses_image_without_build(monkeypatch, tmp_path):
    context = _context(tmp_path, "<p>same</p>")
    calls: list = []
    monkeypatch.setattr(runtime, "_run", _fake({_tag(context)}, calls))
    image = runtime._build_if_needed(("kiri",), tmp_path, "proj", "nes", {"build": "./image"})
    assert image == _tag(context)
    assert not any(args[0] == "build" for args in calls)


def test_stale_image_is_rebuilt_under_new_context_tag(monkeypatch, tmp_path):
    context = _context(tmp_path, "<p>old player</p>")
    old_tag = _tag(context)
    (context / "player.html").write_text("<p>new player</p>")
    calls: list = []
    monkeypatch.setattr(runtime, "_run", _fake({old_tag, "gamecomposer-proj-nes:local"}, calls))
    image = runtime._build_if_needed(("kiri",), tmp_path, "proj", "nes", {"build": "./image"})
    builds = [args for args in calls if args[0] == "build"]
    assert len(builds) == 1 and image == _tag(context) != old_tag
    assert ("--tag", image) == builds[0][1:3]


def test_explicit_image_name_is_tagged_from_context_cache(monkeypatch, tmp_path):
    context = _context(tmp_path, "<p>same</p>")
    calls: list = []
    monkeypatch.setattr(runtime, "_run", _fake({_tag(context)}, calls))
    image = runtime._build_if_needed(("kiri",), tmp_path, "proj", "nes", {"build": "./image", "image": "my/player:dev"})
    assert image == "my/player:dev"
    assert ("tag", _tag(context), "my/player:dev") in calls
