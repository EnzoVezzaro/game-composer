"""Saved console/controller configurations and their use in Create (compose / create_from_parts).

Reuses the fake registry from test_registry.py; nothing touches the network.
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest
import yaml

from gamecomposer import api
from gamecomposer.library import Library, LibraryError
from gamecomposer.registry import RegistryError

from test_registry import BASE, REPO, net, registry, sandboxes  # noqa: F401  (pytest fixtures)

ROM = REPO / "templates/02-nes-local-homebrew/assets/table_tennis_v1.0.nes"


def test_console_config_add_edit_remove_persists(registry, tmp_path):
    lib = Library(tmp_path / "data")
    saved = lib.add_console_config(registry, base_id="jsnes-nes", name="Big NES",
                                   settings={"cpus": "2", "memory": "512MiB", "port": "9090", "network": "none"})
    assert saved["source"] == "config" and saved["baseId"] == "jsnes-nes" and saved["platform"] == "nes"
    assert saved["settings"] == {"cpus": 2, "memory": "512MiB", "port": 9090, "network": "none"}
    # A fresh Library on the same folder is an app restart.
    reloaded = Library(tmp_path / "data").load()["consoles"]
    assert [c["id"] for c in reloaded] == [saved["id"]]
    edited = lib.update_config("console", saved["id"], registry, name="Bigger NES", settings={"memory": "1GiB"})
    assert edited["name"] == "Bigger NES" and edited["settings"] == {"memory": "1GiB"}
    lib.remove("console", saved["id"])
    assert Library(tmp_path / "data").load()["consoles"] == []


@pytest.mark.parametrize("settings, message", [
    ({"cpus": 0}, "CPUs"), ({"cpus": "x"}, "CPUs"), ({"memory": "lots"}, "memory"),
    ({"port": 70000}, "port"), ({"port": "80.5"}, "port"), ({"network": "host"}, "network"), ({"gpu": 1}, "unknown"),
])
def test_console_settings_are_validated(registry, tmp_path, settings, message):
    with pytest.raises(LibraryError, match=message):
        Library(tmp_path / "data").add_console_config(registry, base_id="jsnes-nes", settings=settings)


def test_console_config_needs_a_registry_console(registry, tmp_path):
    with pytest.raises(RegistryError):
        Library(tmp_path / "data").add_console_config(registry, base_id="nope")


def test_controller_config_add_edit_validate(registry, tmp_path):
    lib = Library(tmp_path / "data")
    pad = lib.add_controller_config(registry, base_id="nes-pad", name="Swapped", gamepads=2, mapping={"a": "east", "b": "south", "start": ""})
    assert pad["mapping"] == {"a": "east", "b": "south"} and pad["gamepads"] == 2 and pad["platforms"] == ["nes"]
    assert pad["name"] == "Swapped"
    with pytest.raises(LibraryError, match="not a button"):
        lib.add_controller_config(registry, base_id="nes-pad", mapping={"turbo": "south"})
    with pytest.raises(LibraryError, match="gamepads"):
        lib.add_controller_config(registry, base_id="nes-pad", gamepads=9)
    with pytest.raises(LibraryError, match="target"):
        lib.add_controller_config(registry, base_id="nes-pad", mapping={"a": "bad target!"})
    edited = lib.update_config("controller", pad["id"], registry, gamepads=1, mapping={"a": "west"})
    assert edited["mapping"] == {"a": "west"} and edited["gamepads"] == 1
    with pytest.raises(LibraryError, match="cannot edit"):
        lib.update_config("controller", pad["id"], registry, platforms=["snes"])


def test_registry_items_are_not_edited_as_configs(registry, tmp_path):
    lib = Library(tmp_path / "data")
    lib.add_from_registry(registry, "console", "jsnes-nes")
    with pytest.raises(LibraryError, match="registry"):
        lib.update_config("console", "jsnes-nes", registry, name="x")


def test_local_game_on_a_saved_console_and_compose_uses_every_part(registry, sandboxes, tmp_path):
    lib = Library(sandboxes.root)
    console = lib.add_console_config(registry, base_id="jsnes-nes", name="My NES", settings={"cpus": 2, "memory": "384MiB", "port": 9191})
    pad = lib.add_controller_config(registry, base_id="nes-pad", name="My pad", gamepads=2, mapping={"a": "west"})
    rom = tmp_path / "homebrew.nes"
    rom.write_bytes(ROM.read_bytes())
    game = lib.add_local_game(rom, title="Homebrew", console_id=console["id"], registry=registry)
    assert game["consoleId"] == console["id"] and game["platform"] == "nes"

    project = sandboxes.create_from_parts("From library", console_id=console["id"], game_id=game["id"], controller_id=pad["id"])
    from gamecomposer.core import load
    service = load(Path(project["path"]) / "gamecomposer.yml")["services"]["nes"]
    assert service["resources"] == {"cpus": 2, "memory": "384MiB"}
    assert service["outputs"]["port"] == 9191
    assert service["controls"]["gamepads"] == 2 and service["controls"]["mapping"]["a"] == "west"
    assert service["game"]["source"]["sha256"] == game["sha256"]
    meta = json.loads((Path(project["path"]) / "project.json").read_text())
    assert meta["source"] == {"kind": "parts", "consoleId": console["id"], "gameId": game["id"], "controllerId": pad["id"]}


def test_resolve_parts_requires_console_and_controller(tmp_path):
    lib = Library(tmp_path / "data")
    with pytest.raises(LibraryError, match="console"):
        lib.resolve_parts("", "nes-pad")
    with pytest.raises(LibraryError, match="controller"):
        lib.resolve_parts("jsnes-nes", None)
    assert lib.resolve_parts("jsnes-nes", "nes-pad")["console_settings"] is None


def test_api_add_update_compose_with_library_parts(tmp_path, net, monkeypatch):
    import gamecomposer.registry as reg_mod
    original_init = reg_mod.Registry.__post_init__

    def with_fake_net(self):
        self.fetch = net
        original_init(self)
    monkeypatch.setattr(reg_mod.Registry, "__post_init__", with_fake_net)
    payload = {"registryUrl": BASE + "index.json", "cacheDir": str(tmp_path / "c"), "dataDir": str(tmp_path / "d")}
    console = api.request("library.addConsole", {**payload, "baseId": "jsnes-nes", "name": "Lab NES", "settings": {"memory": "300MiB"}})
    assert console["ok"], console
    pad = api.request("library.addController", {**payload, "baseId": "nes-pad", "name": "Lab pad", "mapping": {"b": "west"}})
    assert pad["ok"], pad
    renamed = api.request("library.updateItem", {**payload, "kind": "controller", "id": pad["data"]["id"], "fields": {"name": "Lab pad 2"}})
    assert renamed["ok"] and renamed["data"]["name"] == "Lab pad 2" and renamed["data"]["mapping"] == {"b": "west"}
    rom = tmp_path / "rom.nes"
    rom.write_bytes(ROM.read_bytes())
    game = api.request("library.addLocalGame", {**payload, "path": str(rom), "title": "Lab game", "consoleId": console["data"]["id"]})
    assert game["ok"], game
    retitled = api.request("library.updateItem", {**payload, "kind": "game", "id": game["data"]["id"], "fields": {"name": "Lab game 2"}})
    assert retitled["ok"] and retitled["data"]["name"] == "Lab game 2"
    listed = api.request("library.list", payload)["data"]
    assert [len(listed[k]) for k in ("consoles", "games", "controllers")] == [1, 1, 1]
    detected = api.request("library.detectLocalGame", {**payload, "path": str(rom)})["data"]
    assert detected["consoles"][0]["id"] == console["data"]["id"]
    assert detected["controllers"][0]["id"] == pad["data"]["id"]
    composed = api.request("sandbox.compose", {**payload, "gameId": game["data"]["id"], "consoleId": console["data"]["id"],
                                               "controllerId": pad["data"]["id"]})
    assert composed["ok"] and composed["data"]["ok"], composed
    service = yaml.safe_load(composed["data"]["manifestText"])["services"]["nes"]
    assert service["resources"]["memory"] == "300MiB" and service["controls"]["mapping"]["b"] == "west"
    assert service["game"]["title"] == "Lab game 2"
    named = api.request("sandbox.compose", {**payload, "name": "My Lab World!", "gameId": game["data"]["id"],
                                            "consoleId": console["data"]["id"], "controllerId": pad["data"]["id"]})
    assert named["ok"] and yaml.safe_load(named["data"]["manifestText"])["name"] == "my-lab-world"
    missing = api.request("sandbox.compose", {**payload, "gameId": game["data"]["id"], "consoleId": console["data"]["id"]})
    assert missing["ok"] is False and "controller" in missing["error"]["message"]
    removed = api.request("library.remove", {**payload, "kind": "controller", "id": pad["data"]["id"]})
    assert removed["ok"] and removed["data"]["controllers"] == []
