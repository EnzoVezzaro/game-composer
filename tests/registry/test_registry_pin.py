"""The published registry pin (commit + index SHA-256) and what it lists.

``fixtures/pinned-index-2026.11.29.1.json`` is a byte-for-byte copy of
``index.json`` at the pinned commit, so these checks run offline.
"""
from __future__ import annotations

import hashlib
import json
from collections import Counter
from pathlib import Path

import pytest

from gamecomposer.registry import (
    DEFAULT_INDEX_URL, REGISTRY_COMMIT, REGISTRY_INDEX_SHA256, Registry, IntegrityError, validate_index,
)

PINNED = Path(__file__).with_name("fixtures") / "pinned-index-2026.11.29.1.json"
RAW = PINNED.read_bytes()
INDEX = json.loads(RAW)


def test_pin_is_the_published_round_two_commit():
    assert REGISTRY_COMMIT == "12df9d4f888a24ed72b9be245baa1535f74d8f9a"
    assert REGISTRY_INDEX_SHA256 == "5cff9d0bde961207dff53133eb3f8290e86eafd2fdd41ebd7c21aebe5e83b685"
    assert REGISTRY_COMMIT in DEFAULT_INDEX_URL


def test_fixture_is_the_pinned_index_byte_for_byte():
    assert hashlib.sha256(RAW).hexdigest() == REGISTRY_INDEX_SHA256
    assert validate_index(INDEX) is INDEX
    assert INDEX["version"] == "2026.11.29.1"


def test_pinned_index_counts():
    counts = Counter(entry["kind"] for entry in INDEX["entries"])
    assert counts == {"console": 20, "game": 46, "controller": 20, "template": 10}


@pytest.mark.parametrize("entry_id,kind,platform", [
    ("ejs-md-genesis", "console", "md"), ("ejs-md-picodrive", "console", "md"),
    ("ejs-sms-picodrive", "console", "sms"), ("ejs-lynx-handy", "console", "lynx"),
    ("ejs-a5200-a5200", "console", "a5200"),
    ("genesis-dungeon-md", "game", "md"), ("tree-jumper-lynx", "game", "lynx"),
    ("lost-miner-5200", "game", "a5200"),
])
def test_new_consoles_and_games(entry_id, kind, platform):
    entry = next(e for e in INDEX["entries"] if e["id"] == entry_id)
    assert entry["kind"] == kind and entry["platform"] == platform


@pytest.mark.parametrize("controller,platform", [
    ("md-pad", "md"), ("lynx-pad", "lynx"), ("a5200-pad", "a5200"),
    ("8bitdo-pad", "lynx"), ("switch-pro-pad", "a5200"), ("arcade-stick", "md"),
])
def test_new_controllers_map_new_platforms(controller, platform):
    entry = next(e for e in INDEX["entries"] if e["id"] == controller)
    assert platform in entry["defaultMapping"]


def test_default_registry_checks_the_pinned_sha(tmp_path, monkeypatch):
    monkeypatch.delenv("GAMECOMPOSER_REGISTRY_URL", raising=False)
    fetched = []

    def fetch(url):
        fetched.append(url)
        return RAW

    catalog = Registry(cache=tmp_path, fetch=fetch).catalog()
    assert fetched == [DEFAULT_INDEX_URL]
    assert catalog["state"] == "online" and catalog["version"] == "2026.11.29.1"
    ids = {entry["id"] for entry in catalog["index"]["entries"]}
    assert {entry["id"] for entry in INDEX["entries"]} <= ids  # plus the built-in N64 entries

    tampered = RAW.replace(b"2026.11.29.1", b"2026.11.29.9", 1)
    with pytest.raises(IntegrityError):
        Registry(cache=tmp_path / "other", fetch=lambda url: tampered).catalog()


@pytest.mark.parametrize("suffix,platform,console", [
    (".md", "md", "ejs-md-genesis"), (".gen", "md", "ejs-md-genesis"), (".smd", "md", "ejs-md-picodrive"),
    (".bin", "md", "ejs-md-genesis"), (".lnx", "lynx", "ejs-lynx-handy"), (".a52", "a5200", "ejs-a5200-a5200"),
])
def test_new_rom_extensions_preselect_new_consoles(tmp_path, suffix, platform, console):
    from gamecomposer import api
    index = tmp_path / "index.json"
    index.write_bytes(RAW)
    rom = tmp_path / f"mine{suffix}"
    rom.write_bytes(b"homebrew")
    payload = {"registryUrl": index.as_uri(), "cacheDir": str(tmp_path / "cache"),
               "dataDir": str(tmp_path / "data"), "path": str(rom)}
    detected = api.request("library.detectLocalGame", payload)
    assert detected["ok"], detected
    assert detected["data"]["platform"] == platform
    assert console in [c["id"] for c in detected["data"]["consoles"]]


def test_folder_import_picks_up_new_rom_extensions():
    from gamecomposer.library import GAME_SUFFIXES
    assert {".md", ".gen", ".bin", ".smd", ".lnx", ".a52"} <= GAME_SUFFIXES
