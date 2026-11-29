"""Item 191: game covers reach the desktop cards as data URIs.

Only covers the library itself stored are read; a moved, tampered or foreign
file yields no image. Reuses the fake registry; nothing touches the network.
"""
from __future__ import annotations

import base64
from pathlib import Path

from gamecomposer import api
from gamecomposer.library import Library

from test_registry import BASE, REPO, net, registry, sandboxes  # noqa: F401  (pytest fixtures)

ROM = REPO / "templates/02-nes-local-homebrew/assets/table_tennis_v1.0.nes"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")


def _game(tmp_path, registry, cover=True):
    lib = Library(tmp_path / "data")
    path = None
    if cover:
        path = tmp_path / "cover.png"
        path.write_bytes(PNG)
    return lib, lib.add_local_game(ROM, title="Homebrew", console_id="jsnes-nes", registry=registry, cover_path=path)


def test_stored_cover_is_returned_as_data_uri(registry, tmp_path):
    lib, game = _game(tmp_path, registry)
    out = lib.cover_data(game["id"])
    assert out["id"] == game["id"]
    assert out["dataUri"] == "data:image/png;base64," + base64.b64encode(PNG).decode()


def test_game_without_cover_has_no_image(registry, tmp_path):
    lib, game = _game(tmp_path, registry, cover=False)
    assert lib.cover_data(game["id"]) == {"id": game["id"], "dataUri": None}


def test_tampered_cover_is_refused(registry, tmp_path):
    lib, game = _game(tmp_path, registry)
    Path(game["coverPath"]).write_bytes(PNG + b"x")
    assert lib.cover_data(game["id"])["dataUri"] is None


def test_cover_path_outside_the_store_is_refused(registry, tmp_path):
    lib, game = _game(tmp_path, registry)
    outside = tmp_path / "elsewhere.png"
    outside.write_bytes(PNG)
    data = lib.load()
    for item in data["games"]:
        if item["id"] == game["id"]:
            item["coverPath"] = str(outside)
    lib._save(data)
    assert lib.cover_data(game["id"])["dataUri"] is None


def test_api_exposes_library_cover():
    assert "library.cover" in api.REGISTRY_OPERATIONS
