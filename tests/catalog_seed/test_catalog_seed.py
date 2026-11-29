"""Tests for the additive local catalog seed (10 consoles / 10 games / 10 controllers).

Every entry must survive a round trip through the SQLite catalog and be usable
through the real API: a platform-compatible compose must validate, and a game
must be creatable as a sandbox with its stored ROM verified byte for byte.
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
from pathlib import Path

import pytest
import yaml

from gamecomposer import api, catalog_seed
from gamecomposer.library import Library
from gamecomposer.registry import Registry, cache_dir


@pytest.fixture
def seeded(tmp_path):
    registry = Registry(cache=cache_dir())
    library = Library(tmp_path / "data")
    installed = catalog_seed.install(library, registry)
    base = {"dataDir": str(tmp_path / "data"), "cacheDir": str(cache_dir()),
            "registryUrl": registry.index_url}
    return registry, library, installed, base


def row_counts(library: Library) -> dict:
    with sqlite3.connect(library.catalog.path) as db:
        return {kind: db.execute("SELECT COUNT(*) FROM catalog_items WHERE kind=?", (kind,)).fetchone()[0]
                for kind in ("console", "game", "controller")}


def test_seed_reaches_ten_of_each_kind(seeded):
    _, library, installed, _ = seeded
    assert {k: len(v) for k, v in installed.items()} == {"consoles": 10, "games": 10, "controllers": 10}
    assert row_counts(library) == {"console": 10, "game": 10, "controller": 10}
    snapshot = library.load()
    assert all(len(snapshot[section]) >= 10 for section in ("consoles", "games", "controllers"))


def test_every_entry_has_required_fields_and_provenance(seeded):
    _, library, installed, _ = seeded
    for kind, items in installed.items():
        for item in items:
            row = library.catalog.row(item["id"])
            assert item.get("id") and item.get("name"), item
            assert row is not None and row["provenance"] in catalog_seed.PROVENANCE_ALLOWED
            assert item.get("addedAt", 0) > 0
            if item.get("sha256"):
                assert len(item["sha256"]) == 64
                assert item.get("size", 0) > 0
            if kind == "game":
                assert item["platform"] == "nes"
                assert Path(item["storedPath"]).is_file()
                assert hashlib.sha256(Path(item["storedPath"]).read_bytes()).hexdigest() == item["sha256"]


def test_install_is_additive_and_idempotent(seeded, tmp_path):
    registry, library, installed, _ = seeded
    before = row_counts(library)
    again = catalog_seed.install(library, registry)
    assert {k: len(v) for k, v in again.items()} == {k: len(v) for k, v in installed.items()}
    assert row_counts(library) == before
    # An unrelated, user-entered entry must survive re-seeding.
    other = tmp_path / "unrelated.nes"
    other.write_bytes(b"unrelated-user-upload-" + str(tmp_path).encode())
    user = library.add_uploaded_file(other, kind="game", name="Unrelated upload",
                                     console_id="jsnes-nes", registry=registry)
    catalog_seed.install(library, registry)
    assert library.item("game", user["id"])["name"] == "Unrelated upload"


def test_real_api_composes_every_console_and_controller(seeded):
    registry, library, installed, base = seeded
    games = [item for item in installed["games"] if item.get("platform") == "nes"]
    for console in installed["consoles"]:
        platform = library.console_entry(console["id"], registry)["platform"]
        game = games[0]["id"] if platform == "nes" else {"snes": "pocket-bugs", "n64": "tortimer"}[platform]
        controller = next(c for c in registry.entries("controller") if platform in c.get("defaultMapping", {}))
        result = api.request("sandbox.compose", {**base, "name": f"compose-{console['id']}",
                                                  "consoleId": console["id"], "gameId": game,
                                                  "controllerId": controller["id"]})
        assert result["ok"] and result["data"]["ok"] and not result["data"]["errors"], (console["id"], result)
        document = yaml.safe_load(result["data"]["manifestText"])
        assert document["services"][platform]["controls"]["mapping"]
    for controller in installed["controllers"]:
        platform = controller.get("platform") or sorted(
            registry.entry("controller", controller.get("baseId", controller["id"]))["defaultMapping"])[0]
        game = games[0]["id"] if platform == "nes" else {"snes": "pocket-bugs", "n64": "tortimer"}[platform]
        console = next(c["id"] for c in installed["consoles"]
                       if library.console_entry(c["id"], registry)["platform"] == platform)
        result = api.request("sandbox.compose", {**base, "name": f"compose-{controller['id']}",
                                                  "consoleId": console, "gameId": game,
                                                  "controllerId": controller["id"]})
        assert result["ok"] and result["data"]["ok"] and not result["data"]["errors"], (controller["id"], result)


def test_every_seeded_game_creates_a_verified_sandbox(seeded):
    _, library, installed, base = seeded
    for game in installed["games"]:
        name = f"seed-{game['id']}"
        created = api.request("sandbox.create", {**base, "name": name, "consoleId": "jsnes-nes",
                                                  "controllerId": "nes-pad", "gameId": game["id"]})
        assert created["ok"], (game["id"], created)
        manifest = Path(created["data"]["manifestPath"])
        document = yaml.safe_load(manifest.read_text(encoding="utf-8"))
        source = document["services"]["nes"]["game"]["source"]
        rom = manifest.parent / source["path"][2:]
        assert rom.is_file()
        assert source["sha256"] == game["sha256"]
        assert hashlib.sha256(rom.read_bytes()).hexdigest() == game["sha256"]


def test_evidence_report_is_generated(tmp_path):
    from verify import main as verify_main
    evidence = tmp_path / "evidence"
    code = verify_main(["--data-dir", str(tmp_path / "data"), "--evidence-dir", str(evidence)])
    assert code == 0
    report = json.loads((evidence / "report.json").read_text())
    assert report["counts"] == {"consoles": 10, "games": 10, "controllers": 10}
    assert report["persistence"]["status"] == "PASS"
    assert len(list(evidence.glob("*-*.json"))) >= 30
