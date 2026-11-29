"""Tests for the additive registry-staging catalog.

No network is used: ROM bytes are supplied by a fetcher stub where the library
installer is exercised.  The rest checks the committed registry-shaped index,
its SHA-256 pins, its licenses and its composability through the real API.
"""
from __future__ import annotations

import copy
import hashlib
import json
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))

from gamecomposer import catalog_seed, preview, staging_catalog  # noqa: E402
from gamecomposer.api import request  # noqa: E402
from gamecomposer.library import Library  # noqa: E402
from gamecomposer.registry import Registry, validate_index  # noqa: E402


def fake_registry(tmp_path: Path) -> Registry:
    """A Registry with staged entries only; no network and no remote cache."""
    from gamecomposer import local_catalog
    base = {"schemaVersion": 1, "version": "test", "entries": local_catalog.entries("x86_64")}
    index = staging_catalog.merge(base)
    path = tmp_path / "index.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(index), encoding="utf-8")
    return Registry(index_url=path.as_uri(), index_sha256=None, cache=tmp_path)

SPEC = json.loads((staging_catalog.STAGING / "catalog-spec.json").read_text(encoding="utf-8"))
INDEX = staging_catalog.load_index()
BY_KIND = {kind: [e for e in INDEX["entries"] if e["kind"] == kind]
           for kind in ("console", "game", "controller")}


def test_index_is_valid_registry_format():
    assert validate_index(INDEX) is INDEX
    assert INDEX["schemaVersion"] == 1
    assert len(BY_KIND["console"]) == 13
    assert len(BY_KIND["game"]) >= 30
    assert len(BY_KIND["controller"]) >= 11
    ids = [(e["kind"], e["id"]) for e in INDEX["entries"]]
    assert len(ids) == len(set(ids))


def test_all_file_pins_match_committed_bytes():
    for entry in INDEX["entries"]:
        for item in entry["files"]:
            path = staging_catalog.STAGING / item["path"]
            data = path.read_bytes()
            assert len(data) == item["size"], path
            assert hashlib.sha256(data).hexdigest() == item["sha256"], path
            assert item.get("localPath") == str(path)


def test_games_are_pinned_by_url_and_license():
    for game in BY_KIND["game"]:
        rom = game["rom"]
        assert rom["bundled"] is False
        assert rom["url"].startswith("https://"), game["id"]
        assert len(rom["sha256"]) == 64 and rom["size"] > 0
        assert game["license"], game["id"]
        assert game["licenseFile"], game["id"]
        assert (staging_catalog.STAGING / game["licenseFile"]).is_file()
        assert game["consoles"], game["id"]


def test_player_pages_use_the_declared_core_and_input_boundary():
    for console in BY_KIND["console"]:
        spec = next(s for s in SPEC["consoles"] if s["id"] == console["id"])
        player = next(f for f in console["files"] if f["path"].endswith("player.html"))
        text = (staging_catalog.STAGING / player["path"]).read_text(encoding="utf-8")
        assert f"EJS_core = '{spec['core']}';" in text
        assert "window.__GC_INPUT__" in text and "/emulator.js" in text
        assert "EJS_startOnLoaded = false" in text
        assert console["manifest"]["outputs"]["port"] == spec["port"]


def test_player_pages_are_generated_from_the_shared_shell():
    shell = REPO / "templates" / "_shared" / "player-shell"
    css = (shell / "shell.css").read_text(encoding="utf-8")
    js = (shell / "shell.js").read_text(encoding="utf-8")
    template = (shell / "ejs-player.template.html").read_text(encoding="utf-8")
    hook = (shell / "ejs-hook.js").read_text(encoding="utf-8")
    configs = json.loads((shell / "registry-configs.json").read_text(encoding="utf-8"))
    assert css in template and js in template
    for console in BY_KIND["console"]:
        cid = console["id"]
        cfg = configs[cid]
        rendered = (template
                    .replace("__TITLE__", cfg["title"])
                    .replace("__GAME__", cfg["game"])
                    .replace("__CORE__", cfg["core"])
                    .replace("__ID__", cfg["id"])
                    .replace("__ARIA_LABEL__", cfg["ariaLabel"])
                    .replace("__KEYMAP__", cfg["keymap"])
                    .replace("__CONFIG_JSON__", cfg["configJson"])
                    .replace("__HOOK_SCRIPT__", hook))
        page = staging_catalog.STAGING / console["buildContext"] / "player.html"
        assert rendered == page.read_text(encoding="utf-8"), cid


def test_no_proprietary_bios_is_required():
    bios_free = {"nes", "snes", "gb", "gbc", "gba", "n64", "a2600", "a5200", "a7800",
                 "pce", "ngp", "ws", "vb", "sega32x", "gg", "md", "sms"}
    for console in BY_KIND["console"]:
        assert console["platform"] in bios_free
        assert "biosUrl" not in json.dumps(console["manifest"])


def test_controllers_map_only_to_known_targets():
    allowed = {"south", "east", "west", "north", "start", "back", "dpad", "lb", "rb"}
    for controller in BY_KIND["controller"]:
        assert set(controller["buttons"])
        for platform, mapping in controller["defaultMapping"].items():
            assert set(mapping) <= set(controller["buttons"]), controller["id"]
            assert set(mapping.values()) <= allowed, controller["id"]
        assert 0 <= controller["gamepads"] <= 8


def test_merge_is_additive_and_idempotent():
    base = {"schemaVersion": 1, "entries": [{"kind": "console", "id": "jsnes-nes", "name": "keep"}]}
    merged = staging_catalog.merge(base)
    assert base["entries"] == [{"kind": "console", "id": "jsnes-nes", "name": "keep"}]
    assert merged["entries"][0]["id"] == "jsnes-nes"
    again = staging_catalog.merge(merged)
    assert len(again["entries"]) == len(merged["entries"])


def test_every_entry_composes_through_the_real_api(tmp_path):
    """One compatible triple per entry; manifest validation is real, not static."""
    registry = fake_registry(tmp_path / "cache")
    library = Library(tmp_path / "data")
    base = {"dataDir": str(library.root), "cacheDir": str(registry.cache),
            "registryUrl": registry.index_url}
    from gamecomposer import local_catalog
    games = BY_KIND["game"]
    consoles = [*BY_KIND["console"], local_catalog.console_entry("x86_64")]
    controllers = [*BY_KIND["controller"], local_catalog.controller_entry()]

    def platform_of(entry, kind):
        if kind == "console":
            return entry["platform"]
        if kind == "game":
            return entry["platform"]
        return sorted(entry["defaultMapping"])[0]

    for kind, entries in (("console", consoles), ("game", games), ("controller", controllers)):
        for entry in entries:
            platform = platform_of(entry, kind)
            if kind == "game":
                game = entry["id"]
            elif kind == "console":
                game = next(g["id"] for g in games if g["platform"] == platform)
            else:
                game = None
            if kind == "controller":
                # Profiles for platforms without a staged console still compose
                # through their first mapping (preview.controller_mapping).
                console = next((c["id"] for c in consoles if platform in entry["defaultMapping"]),
                               consoles[0]["id"])
                platform = next(c["platform"] for c in consoles if c["id"] == console)
                game = next(g["id"] for g in games if g["platform"] == platform)
            else:
                console = entry["id"] if kind == "console" else next(
                    c["id"] for c in consoles if c["platform"] == platform)
            controller = entry["id"] if kind == "controller" else next(
                c["id"] for c in controllers if platform in c["defaultMapping"])
            if kind == "controller":
                assert controller == entry["id"]
            result = request("sandbox.compose", {**base, "name": f"compose-{kind}-{entry['id']}",
                                                  "consoleId": console, "gameId": game,
                                                  "controllerId": controller})
            assert result["ok"] and result["data"]["ok"], (entry["id"], result)


def test_installer_is_additive_through_library_api(tmp_path, monkeypatch):
    rom = b"stub-rom-bytes-with-known-digest"
    digest = hashlib.sha256(rom).hexdigest()
    entry = {"id": "stub-game", "name": "Stub game", "platform": "gb",
             "consoles": ["ejs-gb-gambatte"], "license": "MIT", "licenseFile": "licenses/stub.json",
             "rom": {"fileName": "stub.gb", "bundled": False, "url": "https://example.test/stub.gb",
                     "sha256": digest, "size": len(rom)}, "files": []}
    specs = {"console": [], "game": [entry], "controller": []}
    monkeypatch.setattr(catalog_seed, "expansion_specs", lambda: specs)
    registry = fake_registry(tmp_path / "cache")
    library = Library(tmp_path / "data")
    before = library.load()["games"]
    installed = catalog_seed.install_expansion(library, registry, fetcher=lambda url: rom)
    assert [i["id"] for i in before] == []
    assert installed["games"][0]["sha256"] == digest
    assert library.catalog.row(installed["games"][0]["id"])["provenance"] == "url"
    again = catalog_seed.install_expansion(library, registry, fetcher=lambda url: rom)
    assert len(again["games"]) == 1
    assert library.load()["games"][0]["id"] == installed["games"][0]["id"]


def test_system_pad_evidence_must_use_its_own_platform(tmp_path):
    from gamecomposer.catalog_seed import expansion_specs
    from e2e import write_report

    evidence = tmp_path / "evidence"
    evidence.mkdir()
    good = {"status": "PASS", "platform": "sms", "consoleId": "ejs-sms-smsplus",
            "controllerId": "sms-pad", "game": {"id": "robozzle-sms", "name": "RoboZZle SMS"}}
    wrong = {"status": "PASS", "platform": "gb", "consoleId": "ejs-gb-gambatte",
             "controllerId": "sms-pad", "game": {"id": "flooder", "name": "Flooder"}}
    write_report([wrong, good], evidence, expansion_specs())
    result = json.loads((evidence / "controller-sms-pad.json").read_text())
    assert result["consoleId"] == "ejs-sms-smsplus"
    assert result["game"]["id"] == "robozzle-sms"


def test_preview_lists_new_entries(tmp_path):
    registry = fake_registry(tmp_path)
    result = preview.preview(registry, "console", "ejs-gb-gambatte")
    assert result["kind"] == "console"
    assert any(g["id"] == "db-flooder" for g in result["games"])
    assert any(c["id"] == "gb-pad" for c in result["controllers"])
