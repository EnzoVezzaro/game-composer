"""Optional sha256 on local ``path`` sources: schema shape + verified at load.

The check is pure core; no runtime.py edit is needed because ``core.load``
runs it on ``up`` and every other lifecycle action.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest
import yaml
from jsonschema import Draft202012Validator

from gamecomposer.core import ManifestError, load, preflight, preflight_path_sources

REPO_ROOT = Path(__file__).resolve().parents[2]
SCHEMA = json.loads((REPO_ROOT / "specs" / "game-compose.schema.json").read_text(encoding="utf-8"))

MINIMAL = {
    "apiVersion": "gamecomposer.dev/v0.2",
    "name": "digest-check",
    "runtime": {"engine": "kiri"},
    "services": {
        "nes": {
            "console": {"platform": "nes"},
            "environment": {
                "os": "linux",
                "image": "alpine:latest",
                "command": ["/bin/sh"],
                "args": [],
                "workingDir": "/",
                "env": {},
            },
            "emulator": {"source": {"path": "./emu"}, "executable": "emu", "args": []},
            "game": {"title": "Game", "source": {"path": "./game.nes"}},
            "controls": {"gamepads": 1, "mapping": {}},
            "resources": {"cpus": 1, "memory": "256MiB"},
            "storage": {"saves": "./saves", "writable": "./scratch"},
            "network": {"mode": "bridge"},
            "outputs": {"video": "none", "audio": "none"},
            "lifecycle": {"restart": "never", "stopGraceSeconds": 10},
        }
    },
}


def _project(tmp_path: Path, rom: bytes = b"rom-bytes") -> tuple[Path, dict]:
    project = tmp_path / "project"
    project.mkdir()
    (project / "game.nes").write_bytes(rom)
    (project / "emu").mkdir()
    document = json.loads(json.dumps(MINIMAL))
    return project, document


def _validator() -> Draft202012Validator:
    return Draft202012Validator(SCHEMA, format_checker=Draft202012Validator.FORMAT_CHECKER)


def test_schema_path_source_allows_optional_sha256_and_rejects_malformed():
    validator = _validator()
    base = json.loads(json.dumps(MINIMAL))
    source = base["services"]["nes"]["game"]["source"]
    assert validator.is_valid(base)  # no sha256: still valid
    source["sha256"] = "a" * 64
    assert validator.is_valid(base)  # optional sha256 on a path source
    assert json.loads(json.dumps(base))["services"]["nes"]["game"]["source"]["sha256"] == "a" * 64
    source["sha256"] = "a" * 63  # not 64 hex chars
    assert not validator.is_valid(base)
    source["sha256"] = "z" * 64  # not hex
    assert not validator.is_valid(base)


def test_load_verifies_path_sha256_and_rejects_tampering(tmp_path):
    project, document = _project(tmp_path)
    rom = (project / "game.nes").read_bytes()
    document["services"]["nes"]["game"]["source"]["sha256"] = hashlib.sha256(rom).hexdigest().upper()
    manifest = project / "gamecomposer.yml"
    manifest.write_text(yaml.safe_dump(document, sort_keys=False), encoding="utf-8")

    loaded = load(manifest)
    source = loaded["services"]["nes"]["game"]["source"]
    assert source["sha256"] == hashlib.sha256(rom).hexdigest().upper()  # original value kept
    assert source["path"] == "./game.nes"

    (project / "game.nes").write_bytes(b"tampered")
    with pytest.raises(ManifestError, match="sha256 does not match"):
        load(manifest)


def test_core_preflight_checks_path_sources_without_runtime(tmp_path):
    project, document = _project(tmp_path)
    rom = (project / "game.nes").read_bytes()
    document["services"]["nes"]["game"]["source"]["sha256"] = hashlib.sha256(rom).hexdigest()

    preflight(document, project)  # ok
    preflight_path_sources(document, project)  # ok

    (project / "game.nes").write_bytes(b"other")
    with pytest.raises(ManifestError, match="sha256 does not match"):
        preflight(document, project)
    with pytest.raises(ManifestError, match="sha256 does not match"):
        preflight_path_sources(document, project)

    # A path source without sha256 is not checked.
    del document["services"]["nes"]["game"]["source"]["sha256"]
    preflight(document, project)


def test_path_sha256_mismatch_is_manifest_error_at_up(tmp_path):
    """`up` reads through core.load, so the same check guards the CLI."""
    project, document = _project(tmp_path)
    document["services"]["nes"]["game"]["source"]["sha256"] = "0" * 64
    manifest = project / "gamecomposer.yml"
    manifest.write_text(yaml.safe_dump(document, sort_keys=False), encoding="utf-8")
    with pytest.raises(ManifestError, match="sha256 does not match"):
        load(manifest)
