"""Golden and migration-hook tests for the additive config resolver."""
import copy

import pytest

from gamecomposer.config import API_VERSION, MIGRATIONS, resolve
from gamecomposer.core import ManifestError


def fixture_manifest():
    return {
        "apiVersion": API_VERSION, "name": "golden", "runtime": {"engine": "kiri"},
        "services": {"main": {
            "console": {"platform": "nes"},
            "environment": {"os": "linux", "image": "example/game", "command": ["run"], "args": [], "workingDir": "/", "env": {}},
            "emulator": {"source": {"path": "./emu"}, "executable": "emu", "args": []},
            "game": {"title": "Homebrew", "source": {"path": "./game.nes"}},
            "controls": {"gamepads": 1, "mapping": {}}, "resources": {"cpus": 1, "memory": "128MiB"},
            "storage": {"saves": "./saves", "writable": "./writable"},
            "network": {"mode": "none"}, "outputs": {"video": "none", "audio": "none"},
            "lifecycle": {"restart": "never", "stopGraceSeconds": 5},
        }},
    }


def test_resolve_golden_defaults_and_deterministic_serialization():
    resolved = resolve(fixture_manifest())
    assert resolved.api_version == API_VERSION
    assert resolved.data["services"]["main"]["depends_on"] == []
    assert resolved.to_json() == resolved.to_json()
    assert resolved.to_json().startswith('{"apiVersion":"gamecomposer.dev/v0.2","name":"golden"')


def test_resolve_does_not_mutate_input():
    manifest = fixture_manifest()
    original = copy.deepcopy(manifest)
    resolve(manifest)
    assert manifest == original


@pytest.mark.parametrize("version", ["gamecompose.dev/v0.1", "gamecomposer.dev/v0.1", "v0.1", 1, "future/v9"])
def test_unsupported_versions_fail_actionably(version):
    manifest = fixture_manifest()
    manifest["apiVersion"] = version
    with pytest.raises(ManifestError, match="apiVersion"):
        resolve(manifest)


def test_unknown_fields_fail_with_schema_path():
    manifest = fixture_manifest()
    manifest["surprise"] = True
    with pytest.raises(ManifestError, match="surprise"):
        resolve(manifest)


def test_future_migration_hook_is_explicit_and_must_return_supported_version():
    manifest = fixture_manifest()
    manifest["apiVersion"] = "gamecomposer.dev/v0.3"
    MIGRATIONS["gamecomposer.dev/v0.3"] = lambda value: {**value, "apiVersion": API_VERSION}
    try:
        assert resolve(manifest).api_version == API_VERSION
    finally:
        del MIGRATIONS["gamecomposer.dev/v0.3"]
