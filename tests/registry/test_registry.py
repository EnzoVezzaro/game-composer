"""Registry loader, preview, library and sandbox creation against a fake local registry.

No network: every URL is served from an in-memory map.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest
import yaml

from gamecomposer import api
from gamecomposer.library import Library, LibraryError
from gamecomposer.preview import compose, preview, validate_text
from gamecomposer.registry import (
    OFFLINE_MESSAGE, IntegrityError, Registry, RegistryError, RegistryUnavailable, validate_index,
)
from gamecomposer.sandboxes import SandboxError, Sandboxes, deep_merge, slugify

REPO = Path(__file__).resolve().parents[2]
BASE = "https://registry.test/c0ffee/"
UPSTREAM_ROM = "https://upstream.test/rom.nes"


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def local_rom_asset() -> str:
    """The ROM asset actually referenced by template 02 (it changed with item 168)."""
    doc = yaml.safe_load((REPO / "templates/02-nes-local-homebrew/gamecomposer.yml").read_text())
    return next(iter(doc["services"].values()))["game"]["source"]["path"].removeprefix("./")


class FakeNet:
    def __init__(self):
        self.files: dict[str, bytes] = {}
        self.online = True
        self.calls: list[str] = []

    def __call__(self, url: str) -> bytes:
        self.calls.append(url)
        if not self.online or url not in self.files:
            raise RegistryUnavailable(f"cannot reach {url}")
        return self.files[url]

    def put(self, path: str, data: bytes) -> dict:
        self.files[BASE + path] = data
        return {"path": path, "size": len(data), "sha256": sha(data)}


def tree(net: FakeNet, src: Path, dest: str) -> list[dict]:
    return [net.put(f"{dest}/{p.relative_to(src).as_posix()}", p.read_bytes())
            for p in sorted(src.rglob("*")) if p.is_file()]


@pytest.fixture
def net():
    net = FakeNet()
    rom = (REPO / "templates/02-nes-local-homebrew/assets/table_tennis_v1.0.nes").read_bytes()
    net.files[UPSTREAM_ROM] = rom
    t01 = tree(net, REPO / "templates/01-nes-url-homebrew", "templates/01-nes-url-homebrew")
    t02 = tree(net, REPO / "templates/02-nes-local-homebrew", "templates/02-nes-local-homebrew")
    # a template whose ROM is not re-hosted: drop it and point at upstream
    t07 = [f for f in t02 if not f["path"].endswith(".nes")]
    t07 = [{**f, "path": f["path"].replace("02-nes-local-homebrew", "07-remote-asset")} for f in t07]
    for f in t07:
        net.files[BASE + f["path"]] = net.files[BASE + f["path"].replace("07-remote-asset", "02-nes-local-homebrew")]
    console_files = tree(net, REPO / "templates/01-nes-url-homebrew/image", "consoles/jsnes-nes/image")
    icon = net.put("consoles/jsnes-nes/icon.svg", b"<svg/>")
    cover = net.put("games/tt/cover.svg", b"<svg>cover</svg>")
    bundled = net.put("games/tt/table_tennis_v1.0.nes", rom)
    layout = net.put("controllers/nes-pad/layout.svg", b"<svg>pad</svg>")
    manifest_of = lambda files, tid: next(f for f in files if f["path"] == f"templates/{tid}/gamecomposer.yml")
    entries = [
        {"kind": "template", "id": "01-nes-url-homebrew", "name": "NES URL", "consoles": ["nes"], "tags": ["starter"],
         "manifest": manifest_of(t01, "01-nes-url-homebrew"), "files": t01, "assets": []},
        {"kind": "template", "id": "02-nes-local-homebrew", "name": "NES local", "consoles": ["nes"],
         "manifest": manifest_of(t02, "02-nes-local-homebrew"), "files": t02, "assets": []},
        {"kind": "template", "id": "07-remote-asset", "name": "Remote asset", "consoles": ["nes"],
         "manifest": manifest_of(t07, "07-remote-asset"), "files": t07,
         "assets": [{"kind": "game", "target": local_rom_asset(), "bundled": False,
                     "url": UPSTREAM_ROM, "sha256": sha(rom), "size": len(rom), "license": "MIT"}]},
        {"kind": "console", "id": "jsnes-nes", "name": "JSNES (NES)", "platform": "nes", "model": "NES-compatible",
         "supportedControls": ["a", "b", "start", "select", "dpad"], "icon": icon,
         "buildContext": "consoles/jsnes-nes/image", "files": console_files + [icon],
         "manifest": {
             "environment": {"os": "linux", "distribution": "alpine", "build": "./image", "command": ["/usr/bin/env"],
                             "args": [], "workingDir": "/gamecomposer", "env": {}},
             "emulator": {"source": {"url": "https://unpkg.com/jsnes@2.1.0/dist/jsnes.min.js",
                                     "sha256": "84946f0dae4bcf3b2dfebe84ad3bfeb1dbcb413bd9b1a69e1f45910a95fd7b41", "maxBytes": 1048576},
                          "executable": "/usr/local/bin/python", "args": ["/opt/player/serve.py", "{game}"]},
             "resources": {"cpus": 1, "memory": "256MiB"},
             "outputs": {"video": "browser-local", "audio": "browser-local", "port": 8080}}},
        {"kind": "game", "id": "tt", "name": "8-Bit Table Tennis", "platform": "nes", "consoles": ["jsnes-nes"],
         "license": "MIT", "cover": cover, "files": [cover, bundled],
         "rom": {"fileName": "table_tennis_v1.0.nes", "bundled": True, "path": bundled["path"],
                 "sha256": bundled["sha256"], "size": bundled["size"]}},
        {"kind": "game", "id": "tt-remote", "name": "Table Tennis (upstream)", "platform": "nes", "consoles": ["jsnes-nes"],
         "license": "MIT", "files": [],
         "rom": {"fileName": "tt.nes", "bundled": False, "url": UPSTREAM_ROM, "sha256": sha(rom), "size": len(rom)}},
        {"kind": "controller", "id": "nes-pad", "name": "NES pad", "gamepads": 1, "layout": layout, "files": [layout],
         "buttons": ["a", "b", "start", "select", "dpad"],
         "defaultMapping": {"nes": {"a": "south", "b": "east", "start": "start", "select": "back", "dpad": "dpad"}}},
    ]
    index = json.dumps({"schemaVersion": 1, "version": "test", "entries": entries}).encode()
    net.files[BASE + "index.json"] = index
    return net


@pytest.fixture
def registry(net, tmp_path):
    return Registry(index_url=BASE + "index.json", cache=tmp_path / "cache", fetch=net)


@pytest.fixture
def sandboxes(registry, tmp_path):
    calls = []
    boxes = Sandboxes(registry=registry, root=tmp_path / "data", runner=lambda p, a, n: calls.append((p, a, n)) or "started")
    boxes.calls = calls
    return boxes


# ---------------------------------------------------------------- catalog

def test_catalog_online_lists_all_kinds(registry):
    catalog = registry.catalog()
    assert catalog["state"] == "online" and catalog["message"] == ""
    assert {e["kind"] for e in catalog["index"]["entries"]} == {"template", "console", "game", "controller"}
    assert [e["id"] for e in registry.entries("controller")] == ["nes-pad"]
    assert [e["id"] for e in registry.entries(query="upstream")] == ["tt-remote"]
    assert {e["id"] for e in registry.entries("game", platform="nes")} == {"tt", "tt-remote"}


def test_catalog_offline_falls_back_to_cache(net, registry, tmp_path):
    registry.catalog()
    registry.file(registry.entry("template", "01-nes-url-homebrew")["manifest"])  # warm the blob cache
    net.online = False
    again = Registry(index_url=registry.index_url, cache=tmp_path / "cache", fetch=net)
    catalog = again.catalog()
    assert catalog["state"] == "offline"
    assert catalog["message"] == OFFLINE_MESSAGE
    assert len(catalog["index"]["entries"]) == 7
    # cached blobs keep previews working offline too
    assert preview(again, "template", "01-nes-url-homebrew")["validation"]["ok"]


def test_catalog_offline_without_cache_is_clear_error(net, tmp_path):
    net.online = False
    with pytest.raises(RegistryUnavailable, match="nothing is cached"):
        Registry(index_url=BASE + "index.json", cache=tmp_path / "empty", fetch=net).catalog()


def test_pinned_index_sha_mismatch_is_rejected(net, tmp_path):
    reg = Registry(index_url=BASE + "index.json", cache=tmp_path / "c", fetch=net, index_sha256="0" * 64)
    with pytest.raises(IntegrityError):
        reg.catalog()


def test_tampered_file_is_rejected(net, registry):
    entry = registry.entry("template", "01-nes-url-homebrew")
    net.files[BASE + entry["manifest"]["path"]] += b"\n# tampered"
    with pytest.raises(IntegrityError):
        registry.file(entry["manifest"])


@pytest.mark.parametrize("bad", [
    {"schemaVersion": 2, "entries": []},
    {"schemaVersion": 1, "entries": [{"kind": "rom", "id": "x", "name": "x"}]},
    {"schemaVersion": 1, "entries": [{"kind": "game", "id": "../x", "name": "x"}]},
    {"schemaVersion": 1, "entries": [{"kind": "game", "id": "x", "name": "x",
                                      "files": [{"path": "../etc/passwd", "size": 1, "sha256": "0" * 64}]}]},
    {"schemaVersion": 1, "entries": [{"kind": "game", "id": "x", "name": "x"}, {"kind": "game", "id": "x", "name": "y"}]},
])
def test_invalid_index_is_rejected(bad):
    with pytest.raises(RegistryError):
        validate_index(bad)


def test_default_registry_is_pinned_to_a_commit():
    reg = Registry(cache=Path("/nonexistent"))
    assert "/game-composer-registry/" in reg.index_url
    assert len(reg.index_url.split("/")[-2]) == 40 and reg.index_sha256


# ---------------------------------------------------------------- preview

def test_template_preview_has_everything_and_creates_nothing(registry, sandboxes):
    result = preview(registry, "template", "01-nes-url-homebrew")
    assert result["validation"] == {"ok": True, "errors": []}
    (service,) = result["services"]
    assert service["name"] == "nes" and service["port"] == 8080
    assert service["resources"] == {"cpus": 1, "memory": "256MiB"}
    assert service["controls"]["gamepads"] == 1 and service["network"] == "bridge"
    assert "apiVersion: gamecomposer.dev/v0.2" in result["manifestText"]
    assert result["files"] and sandboxes.list() == []
    assert not sandboxes.projects_dir.exists()


def test_preview_other_kinds(registry):
    assert preview(registry, "controller", "nes-pad")["layoutSvg"] == "<svg>pad</svg>"
    game = preview(registry, "game", "tt")
    assert [c["id"] for c in game["compatibleConsoles"]] == ["jsnes-nes"]
    assert [c["id"] for c in game["compatibleControllers"]] == ["nes-pad"]
    console = preview(registry, "console", "jsnes-nes")
    assert {g["id"] for g in console["games"]} == {"tt", "tt-remote"}


def test_validate_text_reports_inline_errors():
    bad = validate_text("apiVersion: gamecomposer.dev/v0.2\nname: x\nruntime: {engine: kiri}\nservices: {}\n")
    assert not bad["ok"] and bad["errors"][0]["path"]
    broken = validate_text("name: [unclosed")
    assert not broken["ok"] and broken["errors"][0]["path"] == "<yaml>"


# ---------------------------------------------------------------- library

def test_library_add_favorite_and_local_file(registry, tmp_path):
    lib = Library(tmp_path / "data")
    lib.add_from_registry(registry, "console", "jsnes-nes")
    game = lib.add_from_registry(registry, "game", "tt")
    assert game["consoleId"] == "jsnes-nes" and game["favorite"]
    rom = tmp_path / "My Game.nes"
    rom.write_bytes(b"NES\x1a" + b"\0" * 100)
    cover = tmp_path / "cover.png"
    cover.write_bytes(b"\x89PNG fake")
    local = lib.add_local_game(rom, title="My Game", console_id="jsnes-nes", registry=registry, cover_path=cover)
    assert local["source"] == "local" and local["sha256"] == sha(rom.read_bytes())
    stored = Path(local["storedPath"])
    assert stored.is_relative_to(lib.store) and stored.read_bytes() == rom.read_bytes()
    assert local["originalPath"] == str(rom.resolve()) and local["fileName"] == "My-Game.nes"
    assert Path(local["coverPath"]).read_bytes() == cover.read_bytes()
    assert lib.set_favorite("game", "tt", False)["favorite"] is False
    data = lib.load()
    assert [c["id"] for c in data["consoles"]] == ["jsnes-nes"] and len(data["games"]) == 2
    lib.remove("game", "tt")
    assert [g["id"] for g in lib.load()["games"]] == [local["id"]]


def test_library_accepts_any_game_file_and_folder(registry, tmp_path):
    lib = Library(tmp_path / "data")
    # no license or homebrew gate: whatever the user owns, any extension, any console they pick
    odd = tmp_path / "Commercial Title (USA).sfc"
    odd.write_bytes(b"any bytes the user owns")
    item = lib.add_local_game(odd, console_id="jsnes-nes", registry=registry)
    assert item["name"] == "Commercial Title (USA)" and item["platform"] == "nes"
    assert "license" not in item
    folder = tmp_path / "roms"
    (folder / "sub").mkdir(parents=True)
    (folder / "a.nes").write_bytes(b"a")
    (folder / "sub" / "b.nes").write_bytes(b"b")
    (folder / "readme.txt").write_text("skip me")
    added = lib.add_local_folder(folder, console_id="jsnes-nes", registry=registry)
    assert sorted(g["name"] for g in added) == ["a", "b"]
    with pytest.raises(LibraryError, match="not found"):
        lib.add_local_game(tmp_path / "missing.nes", console_id="jsnes-nes", registry=registry)
    with pytest.raises(LibraryError):
        lib.add_from_registry(registry, "template", "01-nes-url-homebrew")


def test_library_metadata_is_editable(registry, tmp_path):
    lib = Library(tmp_path / "data")
    rom = tmp_path / "g.nes"
    rom.write_bytes(b"game")
    item = lib.add_local_game(rom, console_id="jsnes-nes", registry=registry)
    edited = lib.update_game(item["id"], registry, name="Renamed", notes="beat level 3", favorite=False)
    assert (edited["name"], edited["notes"], edited["favorite"]) == ("Renamed", "beat level 3", False)
    assert lib.mark_played(item["id"])["lastPlayedAt"]
    with pytest.raises(LibraryError, match="cannot edit"):
        lib.update_game(item["id"], registry, sha256="0" * 64)
    assert lib.update_game(item["id"], registry, coverPath=None)["coverPath"] is None


# ---------------------------------------------------------------- create

def test_name_validation_and_uniqueness(sandboxes):
    assert sandboxes.check_name("")["error"] == "Name is required."
    assert not sandboxes.check_name("../evil")["ok"]
    assert sandboxes.check_name("My Table Tennis")["slug"] == "my-table-tennis"
    sandboxes.create_from_template("01-nes-url-homebrew", "My Table Tennis", "first")
    taken = sandboxes.check_name("my table tennis")
    assert not taken["ok"] and "already exists" in taken["error"]
    with pytest.raises(SandboxError):
        sandboxes.create_from_template("01-nes-url-homebrew", "My Table Tennis")


def test_create_from_template_materialises_named_project(sandboxes):
    project = sandboxes.create_from_template(
        "02-nes-local-homebrew", "Local TT", "offline copy",
        overrides={"services": {"nes": {"resources": {"cpus": 2}, "outputs": {"port": 8099}}}})
    folder = Path(project["path"])
    assert project["name"] == "Local TT" and project["description"] == "offline copy"
    assert project["source"] == {"kind": "template", "templateId": "02-nes-local-homebrew", "templateVersion": None}
    assert (folder / "image/Dockerfile").is_file() and (folder / "assets/table_tennis_v1.0.nes").is_file()
    from gamecomposer.core import load
    doc = load(folder / "gamecomposer.yml")
    assert doc["name"] == "local-tt"
    assert doc["services"]["nes"]["resources"]["cpus"] == 2 and doc["services"]["nes"]["outputs"]["port"] == 8099
    assert sandboxes.calls == []  # not started unless asked
    assert not list(sandboxes.projects_dir.glob(".staging-*"))


def test_create_downloads_non_bundled_asset_and_can_start(net, sandboxes):
    project = sandboxes.create_from_template("07-remote-asset", "Remote", start=True)
    assert (Path(project["path"]) / local_rom_asset()).read_bytes() == net.files[UPSTREAM_ROM]
    assert UPSTREAM_ROM in net.calls
    assert project["upResult"] == "started"
    assert sandboxes.calls[0][1] == "up" and sandboxes.calls[0][0].name == "gamecomposer.yml"
    assert sandboxes.get("remote")["lastAction"] == "up"


def test_invalid_edit_creates_nothing(sandboxes):
    with pytest.raises(SandboxError, match="not valid"):
        sandboxes.create_from_template("01-nes-url-homebrew", "Bad", manifest_text="apiVersion: nope\n")
    assert sandboxes.list() == []
    assert not list(sandboxes.projects_dir.glob(".staging-*"))


def test_failed_download_leaves_no_project(net, sandboxes):
    del net.files[UPSTREAM_ROM]
    with pytest.raises(RegistryUnavailable):
        sandboxes.create_from_template("07-remote-asset", "Remote")
    assert sandboxes.list() == [] and not list(sandboxes.projects_dir.glob(".staging-*"))


def test_compose_console_game_controller_with_remap(registry):
    composed = compose(registry, name="combo", console_id="jsnes-nes",
                       game={"title": "TT", "platform": "nes", "fileName": "tt.nes"},
                       controller_id="nes-pad", mapping={"a": "west", "select": None})
    service = composed["document"]["services"]["nes"]
    assert service["controls"]["mapping"] == {"a": "west", "b": "east", "start": "start", "dpad": "dpad"}
    assert service["game"]["source"] == {"path": "./assets/tt.nes"}
    assert {f["target"] for f in composed["files"]} >= {"image/Dockerfile", "image/serve.py"}
    with pytest.raises(RegistryError, match="not a button"):
        compose(registry, name="c", console_id="jsnes-nes", game={"title": "T", "fileName": "t.nes"},
                controller_id="nes-pad", mapping={"turbo": "south"})


def test_create_from_parts_registry_and_local_games(registry, sandboxes, tmp_path):
    project = sandboxes.create_from_parts("Combo", "parts", console_id="jsnes-nes", game_id="tt-remote",
                                          controller_id="nes-pad", mapping={"b": "west"})
    folder = Path(project["path"])
    assert (folder / "assets/tt.nes").is_file() and (folder / "image/Dockerfile").is_file()
    from gamecomposer.core import load
    assert load(folder / "gamecomposer.yml")["services"]["nes"]["controls"]["mapping"]["b"] == "west"

    lib = Library(sandboxes.root)
    rom = tmp_path / "mine.nes"
    rom.write_bytes(b"NES\x1a mine")
    local = lib.add_local_game(rom, title="Mine", console_id="jsnes-nes", registry=registry)
    portable = compose(registry, name="mine", console_id="jsnes-nes", game={**local, "title": local["name"]}, controller_id="nes-pad")["document"]
    portable["services"]["nes"]["game"]["source"]["sha256"] = local["sha256"]
    from gamecomposer.sandboxes import _dump_yaml
    mine = sandboxes.create_from_parts("Mine", console_id="jsnes-nes", game_id=local["id"], controller_id="nes-pad",
                                       manifest_text=_dump_yaml(portable))
    assert (Path(mine["path"]) / "assets/mine.nes").read_bytes() == rom.read_bytes()
    from gamecomposer.core import load
    assert load(Path(mine["path"]) / "gamecomposer.yml")["services"]["nes"]["game"]["source"]["sha256"] == local["sha256"]
    Path(local["storedPath"]).write_bytes(b"changed")
    with pytest.raises(LibraryError, match="changed"):
        sandboxes.create_from_parts("Mine 2", console_id="jsnes-nes", game_id=local["id"], controller_id="nes-pad")


def test_edit_manifest_validation_error_then_valid_save(sandboxes):
    project = sandboxes.create_from_template("01-nes-url-homebrew", "Edit me")
    current = sandboxes.read_manifest(project["id"])
    assert current["ok"]
    broken = current["manifestText"].replace("memory: 256MiB", "memory: lots")
    result = sandboxes.save_manifest(project["id"], broken)
    assert not result["saved"] and "memory" in result["errors"][0]["path"]
    fixed = current["manifestText"].replace("memory: 256MiB", "memory: 384MiB")
    assert sandboxes.save_manifest(project["id"], fixed)["saved"]
    folder = Path(project["path"])
    assert "384MiB" in (folder / "gamecomposer.yml").read_text()
    assert "256MiB" in (folder / "gamecomposer.yml.bak").read_text()
    assert sandboxes.get(project["id"])["lastAction"] == "manifest saved"


def test_helpers():
    assert slugify("  Hello World!! ") == "hello-world"
    base = {"a": {"b": 1, "c": 2}}
    merged = deep_merge(base, {"a": {"b": 3, "c": None}})
    assert merged == {"a": {"b": 3}} and base == {"a": {"b": 1, "c": 2}}


# -------------------------------------------------------------------- api

def test_api_request_envelope(net, tmp_path, monkeypatch):
    import gamecomposer.registry as reg_mod
    original_init = reg_mod.Registry.__post_init__

    def with_fake_net(self):
        self.fetch = net
        original_init(self)
    monkeypatch.setattr(reg_mod.Registry, "__post_init__", with_fake_net)
    payload = {"registryUrl": BASE + "index.json", "cacheDir": str(tmp_path / "c"), "dataDir": str(tmp_path / "d")}
    catalog = api.request("registry.catalog", payload)
    assert catalog["ok"] and catalog["data"]["state"] == "online" and len(catalog["data"]["entries"]) == 7
    prev = api.request("registry.preview", {**payload, "kind": "template", "id": "01-nes-url-homebrew"})
    assert prev["ok"] and prev["data"]["services"][0]["name"] == "nes"
    created = api.request("sandbox.create", {**payload, "templateId": "01-nes-url-homebrew", "name": "Via API"})
    assert created["ok"] and created["data"]["id"] == "via-api"
    listed = json.loads(api.request_json("sandbox.list", json.dumps(payload)))
    assert [p["id"] for p in listed["data"]] == ["via-api"]
    assert api.request("nope")["ok"] is False
    missing = api.request("registry.preview", payload)
    assert missing == {"ok": False, "error": {"type": "KeyError", "message": "missing field 'kind'"}}
    assert json.loads(api.request_json("sandbox.list", "{bad"))["error"]["type"] == "JSONDecodeError"


def test_api_local_rom_detect_compose_and_create_persists_verified_path(tmp_path, net, monkeypatch):
    import gamecomposer.registry as reg_mod
    original_init = reg_mod.Registry.__post_init__
    def with_fake_net(self):
        self.fetch = net
        original_init(self)
    monkeypatch.setattr(reg_mod.Registry, "__post_init__", with_fake_net)
    rom = tmp_path / "local-table-tennis.nes"
    rom.write_bytes((REPO / "templates/02-nes-local-homebrew/assets/table_tennis_v1.0.nes").read_bytes())
    payload = {"registryUrl": BASE + "index.json", "cacheDir": str(tmp_path / "cache"), "dataDir": str(tmp_path / "user-data")}
    detected = api.request("library.detectLocalGame", {**payload, "path": str(rom)})
    assert detected["ok"] and detected["data"]["platform"] == "nes"
    assert "jsnes-nes" in [item["id"] for item in detected["data"]["consoles"]]
    composed = api.request("sandbox.compose", {**payload, "localPath": str(rom), "consoleId": "jsnes-nes", "controllerId": "nes-pad"})
    assert composed["ok"]
    source = yaml.safe_load(composed["data"]["manifestText"])["services"]["nes"]["game"]["source"]
    assert source["path"] == "./assets/local-table-tennis.nes" and source["sha256"] == sha(rom.read_bytes())
    created = api.request("sandbox.createLocal", {**payload, "romPath": str(rom), "consoleId": "jsnes-nes",
                           "controllerId": "nes-pad", "name": "Local ROM", "manifestText": composed["data"]["manifestText"]})
    assert created["ok"]
    manifest = Path(created["data"]["manifestPath"])
    assert manifest.is_file() and (manifest.parent / "assets/local-table-tennis.nes").read_bytes() == rom.read_bytes()


# ------------------------------------------------------- portable manifests

def test_export_copies_local_files_and_runs_with_the_cli(sandboxes, tmp_path):
    import os
    import subprocess
    import sys

    project = sandboxes.create_from_template("02-nes-local-homebrew", "Portable")
    exported = tmp_path / "elsewhere" / "gamecomposer.yml"
    result = sandboxes.export_manifest(project["id"], str(exported))
    assert Path(result["path"]).is_file()
    asset = local_rom_asset()
    assert asset in result["copiedFiles"]
    assert (exported.parent / asset).is_file()
    assert (exported.parent / "image/Dockerfile").is_file()
    env = {**os.environ, "PYTHONPATH": str(REPO)}
    completed = subprocess.run([sys.executable, "-m", "gamecomposer.cli", "--file", str(exported), "config"],
                               cwd=REPO, env=env, capture_output=True, text=True, timeout=60)
    assert completed.returncode == 0, completed.stderr
    assert Path(asset).name in completed.stdout


def test_duplicate_copies_assets_and_renames_the_manifest(sandboxes):
    project = sandboxes.create_from_template("02-nes-local-homebrew", "Original")
    copy = sandboxes.duplicate(project["id"], "Second copy")
    folder = Path(copy["path"])
    assert copy["id"] == "second-copy" and copy["lastAction"] == "duplicated"
    assert (folder / "assets/table_tennis_v1.0.nes").read_bytes() == (
        Path(project["path"]) / "assets/table_tennis_v1.0.nes").read_bytes()
    assert yaml.safe_load((folder / "gamecomposer.yml").read_text())["name"] == "second-copy"
    assert (folder / "project.json").read_text().count("second-copy") >= 1


def test_manifest_import_reports_missing_and_changed_local_files(tmp_path):
    from gamecomposer.api import request

    payload = b"rom-bytes"
    document = yaml.safe_load((REPO / "tests/cli/gamecomposer.local.yml").read_text())
    document["services"]["nes"]["game"]["source"]["sha256"] = sha(payload)
    manifest = tmp_path / "portable" / "gamecomposer.yml"
    manifest.parent.mkdir()
    manifest.write_text(yaml.safe_dump(document, sort_keys=False))
    imported = request("manifest.import", {"path": str(manifest)})
    assert imported["ok"]
    assert imported["data"]["missingFiles"] == [
        {"path": "./image/jsnes.min.js", "sha256": None, "reason": "missing"},
        {"path": "./green.nes", "sha256": sha(payload), "reason": "missing"},
        {"path": "./image", "sha256": None, "reason": "missing"},
    ]
    (manifest.parent / "image").mkdir()
    (manifest.parent / "image/jsnes.min.js").write_bytes((REPO / "tests/cli/image/jsnes.min.js").read_bytes())
    (manifest.parent / "green.nes").write_bytes(b"different")
    changed = request("manifest.import", {"path": str(manifest)})
    assert changed["data"]["missingFiles"] == [
        {"path": "./green.nes", "sha256": sha(payload), "reason": "checksum"}]
    (manifest.parent / "green.nes").write_bytes(payload)
    assert request("manifest.import", {"path": str(manifest)})["data"]["missingFiles"] == []


def test_import_from_url_without_a_base_dir_marks_every_path_source_missing(tmp_path, monkeypatch):
    from gamecomposer import api

    text = (REPO / "tests/cli/gamecomposer.local.yml").read_text()
    monkeypatch.setattr(api, "urlopen", lambda url, timeout: __import__("io").BytesIO(text.encode()), raising=False)
    imported = api.request("manifest.import", {"url": "https://example.test/gamecomposer.yml"})
    assert imported["ok"]
    assert {item["path"] for item in imported["data"]["missingFiles"]} == {"./image/jsnes.min.js", "./green.nes", "./image"}


def test_create_from_parts_accepts_a_renamed_service_and_verifies_the_digest(tmp_path, net, registry, monkeypatch):
    from gamecomposer import api
    import gamecomposer.registry as reg_mod
    original_init = reg_mod.Registry.__post_init__

    def with_fake_net(self):
        self.fetch = net
        original_init(self)
    monkeypatch.setattr(reg_mod.Registry, "__post_init__", with_fake_net)
    rom = tmp_path / "renamed.nes"
    rom.write_bytes((REPO / "templates/02-nes-local-homebrew/assets/table_tennis_v1.0.nes").read_bytes())
    payload = {"registryUrl": BASE + "index.json", "cacheDir": str(tmp_path / "cache"), "dataDir": str(tmp_path / "data")}
    composed = api.request("sandbox.compose", {**payload, "localPath": str(rom), "consoleId": "jsnes-nes",
                                               "controllerId": "nes-pad", "name": "Renamed"})
    assert composed["ok"]
    document = yaml.safe_load(composed["data"]["manifestText"])
    document["services"]["main"] = document["services"].pop("nes")
    text = yaml.safe_dump(document, sort_keys=False)
    created = api.request("sandbox.create", {**payload, "name": "Renamed", "consoleId": "jsnes-nes",
                                             "gameId": "", "controllerId": "nes-pad", "manifestText": text})
    assert not created["ok"]  # gameId is required for create_from_parts
    created = api.request("sandbox.createLocal", {**payload, "romPath": str(rom), "consoleId": "jsnes-nes",
                                                  "controllerId": "nes-pad", "name": "Renamed", "manifestText": text})
    assert created["ok"], created
    manifest = Path(created["data"]["manifestPath"])
    saved = yaml.safe_load(manifest.read_text())
    assert list(saved["services"]) == ["main"]
    assert saved["services"]["main"]["game"]["source"]["sha256"] == sha(rom.read_bytes())
    (manifest.parent / "assets/renamed.nes").write_bytes(b"tampered")
    from gamecomposer.core import ManifestError, load
    with pytest.raises(ManifestError, match="sha256 does not match"):
        load(manifest)


def test_detect_local_game_accepts_unknown_extensions(tmp_path, net, registry, monkeypatch):
    from gamecomposer import api
    import gamecomposer.registry as reg_mod
    original_init = reg_mod.Registry.__post_init__

    def with_fake_net(self):
        self.fetch = net
        original_init(self)
    monkeypatch.setattr(reg_mod.Registry, "__post_init__", with_fake_net)
    odd = tmp_path / "my-game.rom"
    odd.write_bytes(b"anything")
    payload = {"registryUrl": BASE + "index.json", "cacheDir": str(tmp_path / "cache"), "dataDir": str(tmp_path / "data")}
    detected = api.request("library.detectLocalGame", {**payload, "path": str(odd)})
    assert detected["ok"] and detected["data"]["platform"] is None
    assert {item["id"] for item in detected["data"]["consoles"]} >= {"jsnes-nes"}
    assert detected["data"]["controllers"]


@pytest.mark.parametrize("kind,entry_id", [("game", "tt-remote"), ("console", "jsnes-nes")])
@pytest.mark.parametrize("condition", ["good", "missing", "wrong-bytes", "wrong-size", "empty"])
def test_add_from_registry_checks_the_actual_source_before_writing(kind, entry_id, condition, net, registry, tmp_path, monkeypatch):
    index = json.loads(net.files[registry.index_url])
    row = next(e for e in index["entries"] if e["id"] == entry_id)
    source = row["rom"] if kind == "game" else row["manifest"]["emulator"]["source"]
    data = net.files[UPSTREAM_ROM] if kind == "game" else b"synthetic emulator bytes (never executed)"
    source.update(sha256=sha(data), size=len(data))
    # Console runtime source must win; a descriptive URL is not the runtime source.
    if kind == "console":
        row["emulator"] = {"sourceUrl": "https://documentation.test/"}
    if condition == "wrong-size":
        source["size"] += 1
    elif condition == "empty":
        data = b""
        source["sha256"] = sha(data)
        # Games require exact positive size in the descriptor.
        if kind == "console":
            source.pop("size")
    net.files[registry.index_url] = json.dumps(index).encode()
    if condition == "missing":
        net.files.pop(source["url"], None)
    else:
        net.files[source["url"]] = b"corrupted" if condition == "wrong-bytes" else data
    lib = Library(tmp_path / "data")
    boxes = Sandboxes(registry=registry, root=tmp_path / "data",
                      runner=lambda *args: pytest.fail("adding a source must not launch a sandbox"))
    monkeypatch.setattr(api, "_context", lambda p: (registry, lib, boxes))

    response = api.request("library.add", {"kind": kind, "id": entry_id})
    section = "games" if kind == "game" else "consoles"
    assert source["url"] in net.calls
    if condition == "good":
        assert response["ok"], response
        assert response["data"]["id"] == entry_id
        assert "playable" not in response["data"] and "verified" not in response["data"]
        assert [item["id"] for item in lib.load()[section]] == [entry_id]
    else:
        assert not response["ok"], response
        assert not lib.load()[section]
        assert response["error"]["type"] == {
            "missing": "RegistryUnavailable", "wrong-bytes": "IntegrityError", "wrong-size": "IntegrityError",
            "empty": "IntegrityError" if kind == "game" else "RegistryError",
        }[condition]


def test_console_bundled_path_uses_the_project_build_context(net, registry):
    index = json.loads(net.files[registry.index_url])
    console = next(e for e in index["entries"] if e["id"] == "jsnes-nes")
    data = b"synthetic emulator bytes (never executed)"
    file = net.put(console["buildContext"] + "/vendor/core.js", data)
    console["files"].append(file)
    console["manifest"]["emulator"]["source"] = {"path": "./image/vendor/core.js", "sha256": file["sha256"]}
    net.files[registry.index_url] = json.dumps(index).encode()
    entry = registry.entry("console", "jsnes-nes")
    composition = compose(registry, name="Bundled core", console_id=entry["id"],
                          game={"title": "Demo", "fileName": "demo.nes"}, controller_id="nes-pad")
    assert any(f["target"] == "image/vendor/core.js" for f in composition["files"])
    assert registry.source_bytes(entry) == data
    console["buildContext"] = f"./{console['buildContext']}"
    with pytest.raises(RegistryError, match="canonical registry path"):
        validate_index(index)


def test_rom_with_two_transports_prefers_the_declared_bundled_file(net, registry):
    index = json.loads(net.files[registry.index_url])
    game = next(e for e in index["entries"] if e["id"] == "tt")
    game["rom"]["url"] = UPSTREAM_ROM
    net.files[registry.index_url] = json.dumps(index).encode()
    assert registry.source_bytes(registry.entry("game", "tt")) == net.files[BASE + game["rom"]["path"]]
    assert BASE + game["rom"]["path"] in net.calls
    assert UPSTREAM_ROM not in net.calls


def test_integrity_cache_does_not_skip_an_expected_size(net, registry):
    data = net.files[UPSTREAM_ROM]
    assert registry.download(UPSTREAM_ROM, sha(data)) == data
    with pytest.raises(IntegrityError):
        registry.download(UPSTREAM_ROM, sha(data), len(data) + 1)
