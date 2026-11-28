"""Mock-based checks for the bounded URL-source manifest preflight.

Every case operates on an in-memory document. Network and runtime boundaries
are mocked and asserted to stay untouched, so these tests prove the preflight
rejects bad declarations *before* any download or lifecycle work can start.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from gamecomposer.core import (  # noqa: E402
    ManifestError,
    UrlSourcePreflightError,
    load,
    preflight,
    preflight_url_sources,
)

GOOD_SHA = "a" * 64


def _url_source(**overrides):
    source = {
        "url": "https://assets.example.com/game.zip",
        "sha256": GOOD_SHA,
        "maxBytes": 2 * 1024**3,
    }
    source.update(overrides)
    return source


def _v2_document(emulator_source=None, game_source=None):
    # Schema-complete so main's strict load() can reach the preflight gate.
    service = {
        "console": {"platform": "nes"},
        "environment": {
            "os": "linux", "distribution": "alpine", "image": "gamecomposer-test:local",
            "command": ["/usr/bin/env"], "args": [], "workingDir": "/gamecomposer", "env": {},
        },
        "emulator": {
            "source": emulator_source or _url_source(url="https://assets.example.com/emu.tar.gz"),
            "executable": "/usr/local/bin/python", "args": [],
        },
        "game": {"title": "Test Game", "source": game_source or _url_source()},
        "controls": {"gamepads": 1, "mapping": {}},
        "resources": {"cpus": 1, "memory": "256MiB"},
        "storage": {"saves": "./data/saves", "writable": "./data/user"},
        "network": {"mode": "bridge"},
        "outputs": {"video": "browser-local", "audio": "browser-local"},
        "lifecycle": {"restart": "never", "stopGraceSeconds": 3},
    }
    return {"apiVersion": "gamecomposer.dev/v0.2", "name": "test",
            "runtime": {"engine": "kiri"}, "services": {"frontend": service}}


def _v1_document(emulator_source=None, game_source=None):
    return {
        "version": 1,
        "emulator": {"source": emulator_source or {"type": "path", "path": "./bin/emu"}},
        "game": {"source": game_source or {"type": "path", "path": "./rom.nes"}},
    }


class TestBoundedPreflightAcceptsValidShapes:
    def test_valid_url_sources_pass(self):
        document = _v2_document(
            game_source=_url_source(),
            emulator_source=_url_source(url="https://assets.example.com/emu.tar.gz"),
        )
        assert preflight_url_sources(document) is None

    @pytest.mark.parametrize("builder", [_v1_document, _v2_document])
    def test_both_manifest_shapes_are_supported(self, builder):
        assert preflight(builder(game_source=_url_source())) is None

    def test_local_path_sources_are_ignored(self):
        assert preflight_url_sources(_v2_document()) is None
        assert preflight_url_sources(_v1_document()) is None

    def test_max_bytes_at_schema_bounds_is_accepted(self):
        for value in (1, 8 * 1024**3):
            assert preflight_url_sources(_v2_document(game_source=_url_source(maxBytes=value))) is None


class TestBoundedPreflightRejectsBadShapes:
    @pytest.mark.parametrize(
        "overrides, expected",
        [
            ({"sha256": None}, r"services\.frontend\.game\.source\.sha256"),
            ({"sha256": ""}, r"services\.frontend\.game\.source\.sha256"),
            ({"sha256": "abc123"}, r"services\.frontend\.game\.source\.sha256"),
            ({"sha256": "g" * 64}, r"services\.frontend\.game\.source\.sha256"),
        ],
    )
    def test_missing_or_malformed_sha256(self, overrides, expected):
        document = _v2_document(game_source=_url_source(**overrides))
        with pytest.raises(ValueError, match=expected) as info:
            preflight_url_sources(document)
        assert isinstance(info.value, UrlSourcePreflightError)
        assert "64 hex" in str(info.value)

    @pytest.mark.parametrize(
        "overrides, expected",
        [
            ({"maxBytes": None}, r"services\.frontend\.game\.source\.maxBytes"),
            ({"maxBytes": 0}, r"services\.frontend\.game\.source\.maxBytes"),
            ({"maxBytes": -1}, r"services\.frontend\.game\.source\.maxBytes"),
            ({"maxBytes": 8 * 1024**3 + 1}, r"services\.frontend\.game\.source\.maxBytes"),
            ({"maxBytes": "1024"}, r"services\.frontend\.game\.source\.maxBytes"),
            ({"maxBytes": True}, r"services\.frontend\.game\.source\.maxBytes"),
        ],
    )
    def test_missing_or_invalid_max_bytes(self, overrides, expected):
        document = _v2_document(game_source=_url_source(**overrides))
        with pytest.raises(ValueError, match=expected) as info:
            preflight_url_sources(document)
        assert "8589934592" in str(info.value)

    def test_declared_key_removed_is_rejected(self):
        source = _url_source()
        del source["sha256"]
        with pytest.raises(ValueError, match=r"services\.frontend\.game\.source\.sha256"):
            preflight_url_sources(_v2_document(game_source=source))

    def test_nested_declaration_is_not_reachable(self):
        source = _url_source()
        nested = {"url": source["url"], "integrity": {"sha256": source["sha256"]}, "maxBytes": source["maxBytes"]}
        with pytest.raises(ValueError, match=r"services\.frontend\.game\.source\.sha256"):
            preflight_url_sources(_v2_document(game_source=nested))

    def test_all_bad_sources_are_reported_together(self):
        bad_game = _url_source(sha256="short")
        bad_emulator = _url_source(maxBytes=99**12)
        document = _v2_document(game_source=bad_game, emulator_source=bad_emulator)
        with pytest.raises(ValueError) as info:
            preflight_url_sources(document)
        message = str(info.value)
        assert "services.frontend.game.source.sha256" in message
        assert "services.frontend.emulator.source.maxBytes" in message

    def test_non_https_or_credentialed_url_is_rejected(self):
        for url in ("http://assets.example.com/g.zip", "https://user:pw@assets.example.com/g.zip"):
            with pytest.raises(ValueError, match=r"services\.frontend\.game\.source: 'url'"):
                preflight_url_sources(_v2_document(game_source=_url_source(url=url)))

    def test_non_mapping_root_is_rejected(self):
        with pytest.raises(ManifestError, match="root must be a mapping"):
            preflight_url_sources(["not", "a", "mapping"])

    def test_error_is_actionable_and_explains_no_work_started(self):
        with pytest.raises(ValueError) as info:
            preflight_url_sources(_v2_document(game_source=_url_source(sha256=None)))
        message = str(info.value)
        assert "no network or runtime work was started" in message
        assert "declare both 'sha256'" in message
        assert "'maxBytes'" in message


class TestPreflightRunsBeforeNetworkAndRuntime:
    def test_preflight_itself_makes_no_network_or_runtime_calls(self):
        document = _v2_document(game_source=_url_source())
        with patch("urllib.request.urlopen") as urlopen, patch("subprocess.run") as run:
            preflight_url_sources(document)
        urlopen.assert_not_called()
        run.assert_not_called()

    def test_bad_source_is_rejected_with_network_mocked(self):
        document = _v2_document(game_source=_url_source(sha256=None))
        with patch("urllib.request.urlopen") as urlopen, patch("subprocess.run") as run:
            with pytest.raises(UrlSourcePreflightError):
                preflight_url_sources(document)
        urlopen.assert_not_called()
        run.assert_not_called()

    def test_load_runs_preflight_before_returning_document(self, tmp_path):
        manifest = tmp_path / "gamecomposer.json"
        manifest.write_text(json.dumps(_v2_document(game_source=_url_source())), encoding="utf-8")
        with patch("gamecomposer.core.preflight_url_sources") as guard:
            document = load(manifest)
        guard.assert_called_once()
        assert guard.call_args.args[0] == document

    def test_load_propagates_preflight_error_before_fetch(self, tmp_path):
        manifest = tmp_path / "gamecomposer.json"
        manifest.write_text(json.dumps(_v2_document(game_source=_url_source(sha256=None))), encoding="utf-8")
        with patch("urllib.request.urlopen") as urlopen:
            with patch("subprocess.run") as run:
                with pytest.raises(UrlSourcePreflightError):
                    load(manifest)
        urlopen.assert_not_called()
        run.assert_not_called()


if __name__ == "__main__":
    pytest.main([__file__])
