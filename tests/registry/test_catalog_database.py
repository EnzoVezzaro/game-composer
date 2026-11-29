"""SQLite catalog persistence: migration, dedupe, URL provenance and URL->sandbox.

No network and no Kiri: URL bytes come from an injected fetcher; sandbox
creation runs with ``start=False`` so no container is launched.
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
from pathlib import Path

import pytest
import yaml

from gamecomposer import api
from gamecomposer.catalog_db import CatalogDB
from gamecomposer.library import Library
from gamecomposer.local_catalog import (
    N64_CONSOLE_ID, N64_CONTROLLER_ID, N64_EXAMPLE_LICENSE, N64_EXAMPLE_SHA256, N64_EXAMPLE_SIZE,
    N64_EXAMPLE_URL, game_entry,
    console_entry, controller_entry, emulator_asset,
)

from test_registry import BASE  # noqa: F401  (shared fake-net constant)


@pytest.fixture
def assets():
    rom = b"\x00" * 1024 + b"n64-homebrew-header"
    binary = b"#!/bin/sh\n" + b"gopher64" * 200
    return {
        N64_EXAMPLE_URL: rom,
        emulator_asset()["url"]: binary,
    }


@pytest.fixture
def fetcher(assets):
    def fetch(url):
        try:
            return assets[url]
        except KeyError as exc:
            raise AssertionError(f"unexpected URL fetched: {url}") from exc
    return fetch


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


@pytest.fixture
def pins(assets):
    return {"game": sha(assets[N64_EXAMPLE_URL]), "gameSize": len(assets[N64_EXAMPLE_URL]),
            "emulator": sha(assets[emulator_asset()["url"]])}


def test_pinned_urls_are_the_owner_case():
    assert "gopher64/releases/download/v1.2.4" in emulator_asset()["url"]
    assert N64_EXAMPLE_URL == "https://github.com/celerizer/Tortimer/releases/download/r1/Tortimer.z64"
    assert N64_EXAMPLE_SHA256 == "fee3ad2e7e3bed2e60f2722c5cb828e8831a800a8a09013dff548f17651ae241"
    assert N64_EXAMPLE_SIZE == 229376 and N64_EXAMPLE_LICENSE == "MIT"
    entry = game_entry()
    assert entry["license"] == "MIT" and entry["rom"]["url"] == N64_EXAMPLE_URL
    assert len(emulator_asset()["sha256"]) == 64


class FakeNet:
    def __init__(self, index: bytes):
        self.index = index

    def __call__(self, url: str) -> bytes:
        if url == BASE + "index.json":
            return self.index
        raise AssertionError(f"unexpected registry fetch: {url}")


def n64_registry(tmp_path):
    """Registry with built-in N64 entries, served entirely from a fake URL."""
    from gamecomposer.registry import Registry
    index = {"schemaVersion": 1, "version": "test-n64",
             "entries": [console_entry(), controller_entry()]}
    raw = json.dumps(index).encode()
    return Registry(index_url=BASE + "index.json", cache=tmp_path / "cache", fetch=FakeNet(raw),
                    index_sha256=sha(raw))


# --------------------------------------------------------------- part A

def test_library_json_migrates_into_sqlite_once(tmp_path):
    root = tmp_path / "data"
    root.mkdir()
    mirror = root / "library.json"
    original = {"schemaVersion": 1,
                "consoles": [{"id": "jsnes-nes", "source": "registry", "name": "NES", "addedAt": 1}],
                "games": [{"id": "local-abc", "source": "local", "name": "ROM", "sha256": "a" * 64,
                           "size": 12, "addedAt": 2, "favorite": True}],
                "controllers": [{"id": "nes-pad", "source": "registry", "name": "Pad", "addedAt": 3}]}
    mirror.write_text(json.dumps(original, indent=2), encoding="utf-8")
    before = mirror.read_bytes()

    library = Library(root)
    listed = library.load()
    assert [item["id"] for item in listed["games"]] == ["local-abc"]
    assert library.catalog.path.is_file()
    with sqlite3.connect(library.catalog.path) as db:
        assert db.execute("SELECT count(*) FROM catalog_items").fetchone()[0] == 3
        assert db.execute("SELECT value FROM catalog_meta WHERE key='migratedFromJson'").fetchone()
        game = db.execute("SELECT sha256, size, favorite, provenance FROM catalog_items WHERE id='local-abc'").fetchone()
        assert game == ("a" * 64, 12, 1, "file")

    assert mirror.read_bytes() == before  # migration never touches the old file
    Library(root).load()  # a second open must not duplicate rows
    with sqlite3.connect(library.catalog.path) as db:
        assert db.execute("SELECT count(*) FROM catalog_items").fetchone()[0] == 3


def test_read_through_adds_json_only_entries_and_db_is_authoritative(tmp_path):
    root = tmp_path / "data"
    library = Library(root)
    library.add_from_url("https://example.test/game.nes", kind="game", fetcher=lambda url: b"one",
                         name="From URL")
    mirror = json.loads((root / "library.json").read_text())
    mirror["games"].append({"id": "hand-written", "source": "local", "name": "Added offline",
                            "sha256": "b" * 64, "size": 3, "addedAt": 9, "favorite": False})
    (root / "library.json").write_text(json.dumps(mirror), encoding="utf-8")

    listed = Library(root).load()
    assert {game["id"] for game in listed["games"]} == {"url-" + sha(b"one")[:12], "hand-written"}
    assert Library(root).catalog.find_by_sha256("game", "b" * 64)["id"] == "hand-written"

    Library(root).remove("game", "hand-written")
    assert {game["id"] for game in Library(root).load()["games"]} == {"url-" + sha(b"one")[:12]}
    # Editing the mirror does not override the database row.
    mirror = json.loads((root / "library.json").read_text())
    mirror["games"][0]["name"] = "Tampered mirror"
    (root / "library.json").write_text(json.dumps(mirror), encoding="utf-8")
    assert Library(root).load()["games"][0]["name"] == "From URL"


def test_add_list_find_and_dedupe_by_sha256(tmp_path, fetcher, assets, pins):
    library = Library(tmp_path / "data", fetcher=fetcher)
    game = library.add_from_url(N64_EXAMPLE_URL, name="Tortimer", platform="n64",
                                license="Unknown (user-provided URL)")
    again = library.add_from_url(N64_EXAMPLE_URL, name="A different title", platform="n64")
    assert again["id"] == game["id"]
    assert len(Library(tmp_path / "data").load()["games"]) == 1
    assert game["sha256"] == pins["game"] and game["size"] == pins["gameSize"]
    assert Path(game["storedPath"]).read_bytes() == assets[N64_EXAMPLE_URL]

    assert library.catalog.find_by_url("game", N64_EXAMPLE_URL)["id"] == game["id"]
    assert library.catalog.find_by_sha256("game", pins["game"])["id"] == game["id"]
    row = library.catalog.row(game["id"])
    assert (row["provenance"], row["url"], row["license"], row["sha256"]) == (
        "url", N64_EXAMPLE_URL, "Unknown (user-provided URL)", pins["game"])
    assert row["added_at"] > 0
    assert not library.catalog.find_by_url("console", N64_EXAMPLE_URL)

    emulator = library.add_from_url(emulator_asset()["url"], kind="console", name="gopher64",
                                    platform="n64", license="GPL-3.0", fetcher=fetcher)
    assert emulator["sha256"] == pins["emulator"]
    assert len(library.load()["consoles"]) == 1
    assert library.catalog.row(emulator["id"])["provenance"] == "url"


def test_wrong_pinned_digest_is_rejected(tmp_path, fetcher):
    library = Library(tmp_path / "data", fetcher=fetcher)
    with pytest.raises(ValueError, match="SHA-256 mismatch"):
        library.add_from_url(N64_EXAMPLE_URL, sha256="0" * 64, fetcher=fetcher)
    assert library.load()["games"] == []


# --------------------------------------------------------------- part B

def test_api_url_to_catalog_persistence(tmp_path, monkeypatch, fetcher, pins):
    import gamecomposer.library as library_module
    monkeypatch.setattr(library_module, "fetch_url", fetcher)
    payload = {"dataDir": str(tmp_path / "d"), "cacheDir": str(tmp_path / "c"),
               "registryUrl": BASE + "index.json"}
    added = api.request("library.addFromUrl", {**payload, "url": N64_EXAMPLE_URL, "title": "Tortimer",
                                                "platform": "n64", "size": pins["gameSize"]})
    assert added["ok"], added
    assert added["data"]["sha256"] == pins["game"]
    found = api.request("library.findByUrl", {**payload, "kind": "game", "url": N64_EXAMPLE_URL})
    assert found["ok"] and found["data"]["id"] == added["data"]["id"]
    db = CatalogDB(Path(payload["dataDir"]))
    assert db.row(added["data"]["id"])["provenance"] == "url"
    assert api.request("library.list", payload)["data"]["games"][0]["id"] == added["data"]["id"]


def test_api_url_sources_create_a_persisted_n64_sandbox(tmp_path, monkeypatch, fetcher, assets, pins):
    import gamecomposer.library as library_module
    monkeypatch.setattr(library_module, "fetch_url", fetcher)
    payload = {"dataDir": str(tmp_path / "d"), "cacheDir": str(tmp_path / "c"),
               "registryUrl": BASE + "index.json", "name": "N64 from URLs",
               "emulatorUrl": emulator_asset()["url"], "gameUrl": N64_EXAMPLE_URL,
               "emulatorSha256": pins["emulator"], "gameSha256": pins["game"],
               "title": "Tortimer", "consoleId": N64_CONSOLE_ID,
               "controllerId": N64_CONTROLLER_ID}
    # The fake registry does not know the default URL, so inject N64 entries.
    original_context = api._context

    def context(p):
        registry, library, sandboxes = original_context(p)
        registry._catalog = {"state": "online", "message": "", "url": registry.index_url,
                             "fetchedAt": 0, "version": "test",
                             "index": json.loads(json.dumps({"schemaVersion": 1, "version": "test",
                                                             "entries": [console_entry(), controller_entry()]}))}
        return registry, library, sandboxes

    monkeypatch.setattr(api, "_context", context)
    preview = api.request("sandbox.composeFromUrls", payload)
    assert preview["ok"] and preview["data"]["ok"], preview
    service = yaml.safe_load(preview["data"]["manifestText"])["services"]["n64"]
    assert service["emulator"]["source"]["url"] == emulator_asset()["url"]
    assert service["game"]["source"]["sha256"] == pins["game"]

    created = api.request("sandbox.createFromUrls", payload)
    assert created["ok"], created
    service = yaml.safe_load((Path(created["data"]["manifestPath"])).read_text())["services"]["n64"]
    assert service["game"]["source"]["sha256"] == pins["game"]
    assert service["game"]["source"]["path"].startswith("./assets/")
    assert "url" not in service["game"]["source"]
    assert service["emulator"]["source"]["sha256"] == pins["emulator"]
    assert service["emulator"]["source"]["path"].startswith("./assets/")
    assert service["outputs"]["port"] == 8086

    entries = Library(Path(payload["dataDir"])).load()
    assert [item["id"] for item in entries["games"]] == ["url-" + pins["game"][:12]]
    assert len(entries["consoles"]) == 1 and entries["consoles"][0]["role"] == "emulator"
    assert entries["consoles"][0]["license"] == "GPL-3.0"
    assert created["data"]["source"]["kind"] == "urls"
