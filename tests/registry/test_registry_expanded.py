"""Expanded registry shapes (EmulatorJS consoles, URL-pinned games, per-platform
controllers) and the ``registry`` CLI subcommands.

The fixture is a trimmed copy of the expanded public index; no network is used.
"""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path

import pytest

from gamecomposer import cli, registry_cli
from gamecomposer.registry import (
    DEFAULT_INDEX_URL, REGISTRY_COMMIT, REGISTRY_INDEX_SHA256, REGISTRY_REPO, Registry, RegistryError, RegistryUnavailable,
    entry_platforms, validate_index,
)

FIXTURE = Path(__file__).with_name("fixtures") / "expanded-index.json"
INDEX = json.loads(FIXTURE.read_text(encoding="utf-8"))


def by_id(entry_id: str) -> dict:
    return copy.deepcopy(next(e for e in INDEX["entries"] if e["id"] == entry_id))


def make_registry(tmp_path: Path, index: dict | None = None) -> Registry:
    path = tmp_path / "index.json"
    path.write_text(json.dumps(index or INDEX), encoding="utf-8")
    return Registry(index_url=path.as_uri(), cache=tmp_path / "cache")


# ------------------------------------------------------------------ client

def test_fixture_validates_and_covers_every_kind():
    assert validate_index(INDEX) is INDEX
    assert {e["kind"] for e in INDEX["entries"]} == {"template", "console", "game", "controller"}


def test_pin_is_a_commit_on_the_registry_repo():
    assert len(REGISTRY_COMMIT) == 40 and all(c in "0123456789abcdef" for c in REGISTRY_COMMIT)
    assert DEFAULT_INDEX_URL == f"https://raw.githubusercontent.com/{REGISTRY_REPO}/{REGISTRY_COMMIT}/index.json"


def test_url_override_wins(monkeypatch, tmp_path):
    monkeypatch.setenv("GAMECOMPOSER_REGISTRY_URL", (tmp_path / "x.json").as_uri())
    reg = Registry(cache=tmp_path)
    assert reg.index_url == (tmp_path / "x.json").as_uri()
    assert reg.index_sha256 is None


@pytest.mark.parametrize("entry_id,expected", [
    ("ejs-gba-mgba", ["gba"]),
    ("db-xniq", ["gba"]),
    ("10-console-duo", ["nes", "snes"]),
    ("gba-pad", ["gba"]),
    ("phone-virtual", ["a2600", "gb", "gba", "gbc", "n64", "nes", "snes"]),
])
def test_entry_platforms(entry_id, expected):
    assert entry_platforms(by_id(entry_id)) == expected


def test_platform_filter_spans_kinds(tmp_path):
    reg = make_registry(tmp_path)
    ids = {(e["kind"], e["id"]) for e in reg.entries(platform="gba")}
    assert ids == {("console", "ejs-gba-mgba"), ("game", "db-xniq"), ("controller", "gba-pad"),
                   ("controller", "xbox-pad"), ("controller", "phone-virtual")}
    assert [e["id"] for e in reg.entries("console", platform="A2600")] == ["ejs-a2600-stella"]
    # A console id still matches the games that list it.
    assert [e["id"] for e in reg.entries("game", platform="ejs-nes-fceumm")] == ["db-annalog"]


def test_search_reads_core_model_and_platform(tmp_path):
    reg = make_registry(tmp_path)
    assert [e["id"] for e in reg.entries("console", "stella")] == ["ejs-a2600-stella"]
    assert {e["id"] for e in reg.entries("console", "game boy advance")} == {"ejs-gba-mgba"}


def test_platforms_summary(tmp_path):
    rows = {r["platform"]: r for r in make_registry(tmp_path).platforms()}
    assert rows["gba"]["consoles"] == ["ejs-gba-mgba"]
    assert rows["gba"]["games"] == ["db-xniq"]
    assert set(rows["gba"]["controllers"]) == {"gba-pad", "xbox-pad", "phone-virtual"}
    assert rows["nes"]["templates"] == ["10-console-duo"]


def test_find_across_kinds(tmp_path):
    reg = make_registry(tmp_path)
    assert reg.find("db-xniq")["kind"] == "game"
    with pytest.raises(RegistryError, match="not in the registry"):
        reg.find("missing")
    dup = copy.deepcopy(INDEX)
    dup["entries"].append({**by_id("ejs-gba-mgba"), "id": "gba-pad"})
    with pytest.raises(RegistryError, match="pass a kind"):
        make_registry(tmp_path, dup).find("gba-pad")
    assert make_registry(tmp_path, dup).find("gba-pad", "controller")["kind"] == "controller"


@pytest.mark.parametrize("entry_id,mutate,message", [
    ("db-xniq", lambda e: e["rom"].update(sha256="nope"), "rom must have"),
    ("db-xniq", lambda e: e["rom"].update(url="http://insecure.test/x.gba"), "rom.url must be https"),
    ("db-xniq", lambda e: (e["rom"].pop("url"), e["rom"].pop("path", None)), "needs a url or a path"),
    ("db-xniq", lambda e: e.update(consoles="ejs-gba-mgba"), "consoles must be a list"),
    ("8bit-table-tennis", lambda e: e["rom"].update(path="../escape.nes"), "unsafe path"),
    ("ejs-gba-mgba", lambda e: e.update(platform=""), "platform must be"),
    ("ejs-gba-mgba", lambda e: e.update(core=7), "core must be"),
    ("ejs-gba-mgba", lambda e: e["icon"].update(sha256="x"), "icon.sha256"),
    ("gba-pad", lambda e: e.update(defaultMapping={"gba": "south"}), "defaultMapping"),
])
def test_expanded_fields_are_validated(entry_id, mutate, message):
    index = copy.deepcopy(INDEX)
    entry = next(e for e in index["entries"] if e["id"] == entry_id)
    mutate(entry)
    with pytest.raises(RegistryError, match=message):
        validate_index(index)


def test_catalog_pin_still_validates_every_live_entry():
    raw = (FIXTURE.parent / "pinned-index-2026.12.05.json").read_bytes()
    assert hashlib.sha256(raw).hexdigest() == REGISTRY_INDEX_SHA256
    entries = validate_index(json.loads(raw))["entries"]
    assert sum(e["kind"] == "game" for e in entries) == 46
    assert sum(e["kind"] == "console" for e in entries) == 20


def test_metadata_only_controller_is_still_valid():
    minimal = {"schemaVersion": 1, "entries": [
        {"kind": "controller", "id": "p", "name": "P", "files": []},
    ]}
    assert validate_index(minimal) is minimal


@pytest.mark.parametrize("entry_id,mutate,message", [
    ("db-xniq", lambda e: e.pop("rom"), "rom needs a url or a path"),
    ("db-xniq", lambda e: e["rom"].pop("size"), "size must be a positive integer"),
    ("db-xniq", lambda e: e["rom"].update(bundled="false"), "bundled must be a boolean"),
    ("db-xniq", lambda e: e["rom"].update(bundled=True), "path is required for a bundled ROM"),
    ("db-xniq", lambda e: e["rom"].update(url="https:///a.gba"), "must be https with a host"),
    ("db-xniq", lambda e: e["rom"].update(url="https://test:password@example.test/a.gba"), "no credentials"),
    ("db-xniq", lambda e: e["rom"].update(url="file:///tmp/a.gba"), "must be https"),
    ("db-xniq", lambda e: e["rom"].update(fileName="/tmp/a.gba"), "unsafe path"),
    ("8bit-table-tennis", lambda e: e["rom"].update(path="games/%2e%2e/private.nes"), "unsafe path"),
    ("8bit-table-tennis", lambda e: e["rom"].update(path="games/missing.nes"), "must match one non-empty bundled file"),
    ("8bit-table-tennis", lambda e: e["rom"].update(size=e["rom"]["size"] + 1), "must match one non-empty bundled file"),
    ("8bit-table-tennis", lambda e: (e["rom"].pop("url"), e["rom"].update(bundled=False)), "needs a url or a path"),
    ("ejs-gba-mgba", lambda e: e.pop("manifest"), "manifest.emulator.source needs a url or a path"),
    ("ejs-gba-mgba", lambda e: e["manifest"]["emulator"].pop("source"), "manifest.emulator.source needs a url or a path"),
    ("ejs-gba-mgba", lambda e: e["manifest"]["emulator"]["source"].update(path="./image/core.js"), "exactly one"),
    ("ejs-gba-mgba", lambda e: e["manifest"]["emulator"]["source"].update(maxBytes=True), "maxBytes must be a positive integer"),
    ("ejs-gba-mgba", lambda e: e["manifest"]["emulator"].update(source={"path": "/tmp/core.js", "sha256": "a" * 64}), "unsafe path"),
    ("ejs-gba-mgba", lambda e: e["manifest"]["emulator"].update(source={"path": "./image/missing.js", "sha256": "a" * 64}), "must match one non-empty bundled file"),
])
def test_runtime_sources_are_required_and_actionable(entry_id, mutate, message):
    entry = by_id(entry_id)
    mutate(entry)
    with pytest.raises(RegistryError, match=message):
        validate_index({"schemaVersion": 1, "entries": [entry]})



# ------------------------------------------------------------------ CLI

def run_cli(capsys, tmp_path, *argv, registry=None):
    reg = registry or make_registry(tmp_path)
    code = registry_cli.main(list(argv), prog="kitty registry", registry_factory=lambda: reg)
    out, err = capsys.readouterr()
    return code, out, err


def test_cli_ls_table_and_filters(capsys, tmp_path):
    code, out, _ = run_cli(capsys, tmp_path, "ls", "--kind", "console", "--platform", "gba")
    assert code == 0
    lines = out.strip().splitlines()
    assert lines[0].split() == ["KIND", "ID", "PLATFORM", "VERSION", "LICENSE", "NAME"]
    assert len(lines) == 2 and "ejs-gba-mgba" in lines[1]
    _, out, _ = run_cli(capsys, tmp_path, "ls", "--kind", "controller")
    assert "17 platforms" in out  # wide generic pads are summarised


def test_cli_ls_json_envelope(capsys, tmp_path):
    code, out, _ = run_cli(capsys, tmp_path, "ls", "--platform", "a2600", "--json")
    payload = json.loads(out)
    assert code == 0 and payload["state"] == "online" and payload["version"] == "fixture-expanded"
    assert payload["count"] == len(payload["entries"])
    assert {e["id"] for e in payload["entries"]} >= {"ejs-a2600-stella", "pipes-2600"}


def test_cli_search_show_refresh_platforms(capsys, tmp_path):
    _, out, _ = run_cli(capsys, tmp_path, "search", "xniq", "--json")
    assert [e["id"] for e in json.loads(out)["entries"]] == ["db-xniq"]
    _, out, _ = run_cli(capsys, tmp_path, "search", "zzz-nothing")
    assert "no matching registry entries" in out
    code, out, _ = run_cli(capsys, tmp_path, "show", "ejs-gba-mgba")
    assert code == 0 and "core       gba" in out and "platforms  gba" in out
    _, out, _ = run_cli(capsys, tmp_path, "show", "db-xniq", "--json")
    entry = json.loads(out)["entry"]
    assert entry["rom"]["url"].startswith("https://") and "localPath" not in json.dumps(entry)
    _, out, _ = run_cli(capsys, tmp_path, "refresh", "--json")
    payload = json.loads(out)
    assert payload["counts"] == {"template": 1, "console": 4, "game": 4, "controller": 4}
    _, out, _ = run_cli(capsys, tmp_path, "platforms")
    assert out.splitlines()[0].split() == ["PLATFORM", "CONSOLES", "GAMES", "CONTROLLERS", "TEMPLATES"]


def test_cli_errors_and_offline(capsys, tmp_path):
    code, _, err = run_cli(capsys, tmp_path, "show", "missing")
    assert code == 2 and "not in the registry" in err
    gone = Registry(index_url=(tmp_path / "none.json").as_uri(), cache=tmp_path / "empty")
    code, _, err = run_cli(capsys, tmp_path, "ls", registry=gone)
    assert code == 1 and "unreachable" in err
    # Offline with a cache: data still prints, the notice goes to stderr.
    reg = make_registry(tmp_path)
    reg.catalog()
    (tmp_path / "index.json").unlink()
    offline = Registry(index_url=reg.index_url, cache=tmp_path / "cache")
    code, out, err = run_cli(capsys, tmp_path, "ls", "--json", registry=offline)
    assert code == 0 and json.loads(out)["state"] == "offline" and "Offline" in err


def test_main_cli_routes_registry(monkeypatch, capsys, tmp_path):
    monkeypatch.setenv("GAMECOMPOSER_REGISTRY_URL", make_registry(tmp_path).index_url)
    monkeypatch.setenv("GAMECOMPOSER_CACHE_DIR", str(tmp_path / "cache"))
    assert cli.main(["registry", "ls", "--kind", "game", "--json"]) == 0
    assert json.loads(capsys.readouterr().out)["count"] == 4


# ------------------------------------------------------------------ local ROM detection

@pytest.mark.parametrize("suffix,platform,console", [
    (".a26", "a2600", "ejs-a2600-stella"),
    (".gba", "gba", "ejs-gba-mgba"),
    (".nes", "nes", "ejs-nes-fceumm"),
])
def test_local_rom_extension_uses_registry_platform_ids(tmp_path, suffix, platform, console):
    from gamecomposer import api
    rom = tmp_path / f"mine{suffix}"
    rom.write_bytes(b"homebrew")
    payload = {"registryUrl": make_registry(tmp_path).index_url, "cacheDir": str(tmp_path / "cache"),
               "dataDir": str(tmp_path / "data"), "path": str(rom)}
    detected = api.request("library.detectLocalGame", payload)
    assert detected["ok"], detected
    assert detected["data"]["platform"] == platform
    assert console in [c["id"] for c in detected["data"]["consoles"]]
    assert all(c.get("platform") == platform for c in detected["data"]["consoles"])
    assert {"xbox-pad"} <= {c["id"] for c in detected["data"]["controllers"]}


def test_extension_map_matches_platform_ids_used_by_the_registry():
    from gamecomposer.api import LOCAL_GAME_PLATFORMS
    used = {"nes", "snes", "gb", "gbc", "gba", "n64", "sms", "a2600", "ngp", "ws", "vb", "gg", "md", "pce", "lynx", "a5200"}
    assert used <= set(LOCAL_GAME_PLATFORMS.values()) | {"psx", "nds"}
