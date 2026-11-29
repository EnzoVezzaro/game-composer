"""Library consoles, games and controllers from a pinned URL or a local path,
templates from a pinned URL or a local folder, and Create from those items.

Reuses the fake registry from test_registry.py; nothing touches the network.
"""
from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

import pytest
import yaml

from gamecomposer import api
from gamecomposer.core import load
from gamecomposer.library import Library, LibraryError
from gamecomposer.library_sources import add_source, parse_profile
from gamecomposer import template_sources
from gamecomposer.sandboxes import SandboxError

from test_registry import BASE, REPO, net, registry, sandboxes  # noqa: F401  (pytest fixtures)

ROM = REPO / "templates/02-nes-local-homebrew/assets/table_tennis_v1.0.nes"
PROFILE = REPO / "examples/sources/local/controller/nes-pad.json"
CORE_URL = "https://cores.test/jsnes.min.js"
PAD_URL = "https://pads.test/my-pad.json"
GAME_URL = "https://games.test/tennis.nes"
TEMPLATE_URL = "https://templates.test/gamecomposer.yml"


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


@pytest.fixture
def lib(registry, tmp_path, net):
    net.files[CORE_URL] = b"/* core */ var jsnes = {};"
    net.files[PAD_URL] = PROFILE.read_bytes()
    net.files[GAME_URL] = ROM.read_bytes()
    return Library(tmp_path / "data", fetcher=net)


# ------------------------------------------------------------- consoles

def test_console_from_url_needs_a_pin_and_a_base(lib, registry, net):
    with pytest.raises(LibraryError, match="SHA-256 pin"):
        add_source(lib, registry, "console", url=CORE_URL, base_id="jsnes-nes")
    with pytest.raises(LibraryError, match="base console"):
        add_source(lib, registry, "console", url=CORE_URL, sha256=sha(net.files[CORE_URL]))
    item = add_source(lib, registry, "console", url=CORE_URL, sha256=sha(net.files[CORE_URL]), base_id="jsnes-nes")
    assert item["source"] == "url" and item["role"] == "emulator" and item["baseId"] == "jsnes-nes"
    assert Path(item["storedPath"]).read_bytes() == net.files[CORE_URL]
    assert item["sha256"] in item["storedPath"]  # content-addressed store


def test_console_from_url_mismatch_is_clear(lib, registry):
    with pytest.raises(LibraryError, match="SHA-256 mismatch for https://cores.test/jsnes.min.js: expected a{64}"):
        add_source(lib, registry, "console", url=CORE_URL, sha256="a" * 64, base_id="jsnes-nes")
    assert lib.load()["consoles"] == []


def test_console_from_local_file_is_hashed_and_copied(lib, registry, tmp_path):
    core = tmp_path / "my-core.js"
    core.write_bytes(b"local core")
    item = add_source(lib, registry, "console", path=str(core), base_id="jsnes-nes", name="My core")
    assert item["source"] == "local" and item["role"] == "emulator" and item["sha256"] == sha(b"local core")
    assert item["originalPath"] == str(core.resolve()) and Path(item["storedPath"]).is_file()


def test_console_from_local_folder_is_a_build_context(lib, registry, tmp_path):
    folder = tmp_path / "image"
    shutil.copytree(REPO / "examples/sources/local/image", folder)
    item = add_source(lib, registry, "console", path=str(folder), base_id="jsnes-nes")
    assert item["role"] == "build" and item["buildPath"] == str(folder.resolve()) and len(item["sha256"]) == 64
    (folder / "Dockerfile").unlink()
    with pytest.raises(LibraryError, match="Dockerfile"):
        add_source(lib, registry, "console", path=str(folder), base_id="jsnes-nes")


@pytest.mark.parametrize("bad", ["relative/core.js", "file:///etc/passwd", "http://x.test/a", "/no/such/file"])
def test_bad_paths_are_rejected(lib, registry, bad):
    with pytest.raises(LibraryError):
        add_source(lib, registry, "console", path=bad, base_id="jsnes-nes")


@pytest.mark.parametrize("url", ["http://cores.test/a.js", "file:///etc/passwd", "ftp://cores.test/a.js"])
def test_non_https_urls_are_rejected(lib, registry, url):
    with pytest.raises(LibraryError, match="HTTPS"):
        add_source(lib, registry, "console", url=url, sha256="a" * 64, base_id="jsnes-nes")


def test_url_and_path_together_is_rejected(lib, registry, tmp_path):
    with pytest.raises(LibraryError, match="not both"):
        add_source(lib, registry, "game", url=GAME_URL, sha256="a" * 64, path=str(tmp_path), console_id="jsnes-nes")


# ---------------------------------------------------------------- games

def test_game_from_url_and_from_path(lib, registry, net, tmp_path):
    remote = add_source(lib, registry, "game", url=GAME_URL, sha256=sha(net.files[GAME_URL]), console_id="jsnes-nes")
    assert remote["source"] == "url" and remote["platform"] == "nes"
    other = tmp_path / "other.nes"
    other.write_bytes(b"NES\x1aother")
    local = add_source(lib, registry, "game", path=str(other), console_id="jsnes-nes", name="Other")
    assert local["source"] == "local" and local["name"] == "Other"
    folder = tmp_path / "roms"
    folder.mkdir()
    (folder / "a.nes").write_bytes(b"NES\x1aa")
    added = add_source(lib, registry, "game", path=str(folder), console_id="jsnes-nes")
    assert isinstance(added, list) and added[0]["fileName"] == "a.nes"


def test_game_url_needs_a_pin(lib, registry):
    with pytest.raises(LibraryError, match="SHA-256 pin"):
        add_source(lib, registry, "game", url=GAME_URL, console_id="jsnes-nes")


# ---------------------------------------------------------- controllers

def test_controller_profile_from_url_and_path(lib, registry, net):
    remote = add_source(lib, registry, "controller", url=PAD_URL, sha256=sha(net.files[PAD_URL]))
    assert remote["source"] == "url" and remote["platforms"] == ["nes"] and remote["name"] == "My NES pad"
    local = add_source(lib, registry, "controller", path=str(PROFILE), name="Desk pad")
    assert local["source"] == "local" and local["name"] == "Desk pad" and local["sha256"] == sha(PROFILE.read_bytes())


@pytest.mark.parametrize("profile, message", [
    (b"not json", "not a JSON"), (b"[]", "JSON object"),
    (json.dumps({"defaultMapping": {}}).encode(), "defaultMapping"),
    (json.dumps({"buttons": ["a"], "defaultMapping": {"nes": {"b": "south"}}}).encode(), "not in buttons"),
    (json.dumps({"targets": ["south"], "defaultMapping": {"nes": {"a": "east"}}}).encode(), "unknown target"),
    (json.dumps({"gamepads": 9, "defaultMapping": {"nes": {"a": "south"}}}).encode(), "gamepads"),
])
def test_controller_profiles_are_validated(profile, message):
    with pytest.raises(LibraryError, match=message):
        parse_profile(profile, "pad.json")


# --------------------------------------------- Create from source items

def _world(sandboxes, lib, registry, net, *, console, controller):
    game = add_source(lib, registry, "game", url=GAME_URL, sha256=sha(net.files[GAME_URL]), console_id="jsnes-nes")
    sandboxes.root = lib.root
    return sandboxes.create_from_parts("Sources world", console_id=console["id"], game_id=game["id"],
                                       controller_id=controller["id"], library=lib)


def test_create_from_url_console_and_url_controller_keeps_pins(lib, registry, net, sandboxes):
    console = add_source(lib, registry, "console", url=CORE_URL, sha256=sha(net.files[CORE_URL]), base_id="jsnes-nes")
    pad = add_source(lib, registry, "controller", url=PAD_URL, sha256=sha(net.files[PAD_URL]))
    project = _world(sandboxes, lib, registry, net, console=console, controller=pad)
    folder = Path(project["path"])
    service = load(folder / "gamecomposer.yml")["services"]["nes"]
    assert service["emulator"]["source"]["url"] == CORE_URL and service["emulator"]["source"]["sha256"] == console["sha256"]
    assert service["controls"]["profile"]["url"] == PAD_URL
    # The verified Library copies seed the project's cache: the first up needs no download.
    assert (folder / ".gamecomposer/cache" / console["sha256"] / "jsnes.min.js").read_bytes() == net.files[CORE_URL]
    assert (folder / ".gamecomposer/cache" / pad["sha256"] / "my-pad.json").is_file()


def test_create_from_local_core_build_and_profile_copies_them(lib, registry, net, sandboxes, tmp_path):
    folder = tmp_path / "image"
    shutil.copytree(REPO / "examples/sources/local/image", folder)
    build = add_source(lib, registry, "console", path=str(folder), base_id="jsnes-nes")
    pad = add_source(lib, registry, "controller", path=str(PROFILE))
    project = _world(sandboxes, lib, registry, net, console=build, controller=pad)
    root = Path(project["path"])
    service = load(root / "gamecomposer.yml")["services"]["nes"]
    assert service["environment"]["build"] == "./image" and (root / "image/Dockerfile").is_file()
    assert service["controls"]["profile"] == {"path": f"./controller/{pad['fileName']}", "sha256": pad["sha256"]}

    core = tmp_path / "core.js"
    core.write_bytes(b"local core")
    local_core = add_source(lib, registry, "console", path=str(core), base_id="jsnes-nes")
    game = lib.load()["games"][0]
    second = sandboxes.create_from_parts("Local core", console_id=local_core["id"], game_id=game["id"],
                                         controller_id="nes-pad", library=lib)
    emulator = load(Path(second["manifestPath"]))["services"]["nes"]["emulator"]["source"]
    assert emulator == {"path": "./assets/core.js", "sha256": sha(b"local core")}


def test_api_add_source_and_compose_preview(lib, registry, net, tmp_path, monkeypatch):
    from gamecomposer import api as api_module
    monkeypatch.setattr(api_module, "_context", lambda payload: (registry, lib, None))
    added = api.request("library.addSource", {"kind": "controller", "url": PAD_URL, "sha256": sha(net.files[PAD_URL])})
    assert added["ok"], added
    refused = api.request("library.addSource", {"kind": "controller", "url": PAD_URL})
    assert not refused["ok"] and "SHA-256 pin" in refused["error"]["message"]


# ------------------------------------------------------------ templates

def test_template_from_local_folder_copies_files_and_records_provenance(sandboxes, tmp_path):
    folder = tmp_path / "tpl"
    shutil.copytree(REPO / "examples/sources/local", folder)
    planned = template_sources.plan(sandboxes, {"path": str(folder)})
    assert planned["ok"], planned
    project = template_sources.create(sandboxes, {"path": str(folder)}, "From folder")
    manifest = load(Path(project["manifestPath"]))
    assert manifest["template"] == {"path": str(folder.resolve())}
    assert (Path(project["path"]) / "games/green.nes").is_file()


def test_template_from_pinned_url(sandboxes, net):
    text = (REPO / "examples/sources/remote/gamecomposer.yml").read_text(encoding="utf-8")
    net.files[TEMPLATE_URL] = text.encode()
    digest = sha(text.encode())
    with pytest.raises(SandboxError, match="SHA-256 pin"):
        template_sources.plan(sandboxes, {"url": TEMPLATE_URL})
    with pytest.raises(SandboxError, match="mismatch"):
        template_sources.plan(sandboxes, {"url": TEMPLATE_URL, "sha256": "b" * 64})
    with pytest.raises(SandboxError, match="HTTPS"):
        template_sources.plan(sandboxes, {"url": "file:///etc/passwd", "sha256": digest})
    project = template_sources.create(sandboxes, {"url": TEMPLATE_URL, "sha256": digest}, "From URL")
    assert load(Path(project["manifestPath"]))["template"]["url"] == TEMPLATE_URL


def test_url_template_with_local_files_lists_what_is_missing(sandboxes, net):
    text = (REPO / "examples/sources/local/gamecomposer.yml").read_text(encoding="utf-8")
    net.files[TEMPLATE_URL] = text.encode()
    planned = template_sources.plan(sandboxes, {"url": TEMPLATE_URL, "sha256": sha(text.encode())})
    assert not planned["ok"] and {m["path"] for m in planned["missingFiles"]} >= {"./games/green.nes"}
    with pytest.raises(SandboxError, match="does not include"):
        template_sources.create(sandboxes, {"url": TEMPLATE_URL, "sha256": sha(text.encode())}, "Broken")


def test_template_folder_without_manifest_is_rejected(sandboxes, tmp_path):
    with pytest.raises(SandboxError, match="has no gamecomposer.yml"):
        template_sources.plan(sandboxes, {"path": str(tmp_path)})


def test_url_items_keep_the_url_file_name(lib, registry, net):
    core = add_source(lib, registry, "console", url=CORE_URL, sha256=sha(net.files[CORE_URL]), base_id="jsnes-nes")
    game = add_source(lib, registry, "game", url=GAME_URL, sha256=sha(net.files[GAME_URL]), console_id="jsnes-nes")
    assert core["fileName"] == "jsnes.min.js" and Path(core["storedPath"]).name == "jsnes.min.js"
    assert game["fileName"] == "tennis.nes"
