"""ZIP imports use one validated ROM; only the ROM reaches a world."""
from __future__ import annotations

import io
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

import pytest

from gamecomposer import api, rom_archive
from gamecomposer.core import load
from gamecomposer.library import Library, LibraryError, game_source
from gamecomposer.library_sources import add_source
from test_registry import REPO, net, registry, sandboxes, sha  # noqa: F401

ROM = (REPO / "templates/02-nes-local-homebrew/assets/table_tennis_v1.0.nes").read_bytes()
GAME_ZIP = "https://games.test/tennis.zip"
EMULATOR_URL = "https://cores.test/browser.js"


def archive(*items: tuple[str, bytes]) -> bytes:
    data = io.BytesIO()
    with ZipFile(data, "w", compression=ZIP_DEFLATED) as zip_file:
        for name, contents in items:
            zip_file.writestr(name, contents)
    return data.getvalue()


@pytest.fixture
def zipped_game(tmp_path):
    path = tmp_path / "download.zip"
    path.write_bytes(archive(("games/Table Tennis.NES", ROM), ("Manual.pdf", b"%PDF-1.4"), ("README.txt", b"Game controls")))
    return path


@pytest.fixture
def api_setup(tmp_path, monkeypatch, net, registry, sandboxes, zipped_game):
    library = Library(tmp_path / "library", fetcher=net)
    sandboxes.root = library.root
    monkeypatch.setattr(api, "_context", lambda p: (registry, library, sandboxes))
    net.files[GAME_ZIP] = zipped_game.read_bytes()
    net.files[EMULATOR_URL] = b"// test emulator"
    return library


def test_detect_preview_and_create_use_same_pinned_rom(zipped_game, api_setup):
    detected = api.request("library.detectLocalGame", {"path": str(zipped_game)})
    assert detected["ok"], detected
    assert detected["data"]["extension"] == ".nes" and detected["data"]["archive"]
    assert detected["data"]["title"] == "Table-Tennis"
    assert detected["data"]["platform"] == "nes"
    assert detected["data"]["consoles"][0]["id"] == "jsnes-nes"

    common = {"name": "Local ZIP", "consoleId": "jsnes-nes", "controllerId": "nes-pad"}
    preview = api.request("sandbox.compose", {**common, "localPath": str(zipped_game)})
    assert preview["ok"] and preview["data"]["ok"], preview
    assert api_setup.load()["games"] == []
    created = api.request("sandbox.createLocal", {**common, "romPath": str(zipped_game),
                                                "manifestText": preview["data"]["manifestText"]})
    assert created["ok"], created
    manifest = Path(created["data"]["manifestPath"])
    source = load(manifest)["services"]["nes"]["game"]["source"]
    assert source == {"path": "./assets/Table-Tennis.nes", "sha256": sha(ROM)}
    assert (manifest.parent / source["path"]).read_bytes() == ROM
    assert not list(manifest.parent.rglob("*.zip"))
    assert not list(manifest.parent.rglob("Manual.pdf"))


def test_url_preview_and_create_verify_zip_then_pin_inner_rom(api_setup, net, zipped_game):
    inspected = api.request("library.inspectUrl", {"url": GAME_ZIP, "kind": "game"})
    assert inspected["ok"], inspected
    meta = inspected["data"]
    assert meta["sha256"] == sha(zipped_game.read_bytes())
    assert meta["rom"] == {"fileName": "Table-Tennis.nes", "sha256": sha(ROM), "platform": "nes"}
    common = {"name": "From pinned ZIP", "consoleId": "jsnes-nes", "controllerId": "nes-pad",
              "gameUrl": GAME_ZIP, "gameSha256": meta["sha256"], "gameRom": meta["rom"],
              "emulatorUrl": EMULATOR_URL, "emulatorSha256": sha(net.files[EMULATOR_URL])}
    preview = api.request("sandbox.composeFromUrls", common)
    assert preview["ok"] and preview["data"]["ok"], preview
    import yaml
    prepared = yaml.safe_load(preview["data"]["manifestText"])["services"]["nes"]["game"]["source"]
    assert prepared == {"path": "./assets/Table-Tennis.nes", "sha256": sha(ROM)}
    created = api.request("sandbox.createFromUrls", {**common, "manifestText": preview["data"]["manifestText"]})
    assert created["ok"], created
    manifest = Path(created["data"]["manifestPath"])
    source = load(manifest)["services"]["nes"]["game"]["source"]
    assert source == prepared
    assert (manifest.parent / source["path"]).read_bytes() == ROM
    item = api_setup.load()["games"][0]
    assert item["archiveSha256"] == meta["sha256"]
    assert item["url"] == GAME_ZIP and item["sha256"] == sha(ROM)


def test_url_import_requires_pin_and_preserves_only_rom(zipped_game, api_setup, registry, net):
    with pytest.raises(LibraryError, match="SHA-256 pin"):
        api_setup.add_from_url(GAME_ZIP)
    with pytest.raises(LibraryError, match="SHA-256 mismatch"):
        add_source(api_setup, registry, "game", url=GAME_ZIP, sha256="1" * 64, console_id="jsnes-nes")
    opaque_url = "https://games.test/download"
    net.files[opaque_url] = zipped_game.read_bytes()
    item = add_source(api_setup, registry, "game", url=opaque_url, sha256=sha(zipped_game.read_bytes()), console_id="jsnes-nes")
    assert item["fileName"] == "Table-Tennis.nes" and item["sha256"] == sha(ROM)
    assert game_source(item, registry).read_bytes() == ROM


def test_upload_extracts_without_an_explicit_console(zipped_game, api_setup, registry):
    item = api_setup.add_uploaded_file(zipped_game)
    assert item["platform"] == "nes" and item["fileName"] == "Table-Tennis.nes"
    assert game_source(item, registry).read_bytes() == ROM


@pytest.mark.parametrize(("members", "message"), [
    ((("one.nes", ROM), ("two.nes", ROM)), "exactly one"),
    ((("README.txt", b"Only documentation"),), "exactly one"),
    ((("one.nes", ROM), ("nested.zip", b"Another archive")), "unsupported member"),
    ((("one.nes", b"Not a Nintendo cartridge"),), "does not look like a ROM"),
])
def test_rejected_zip_never_creates_library_entry(members, message, tmp_path, registry):
    path = tmp_path / "bundle.zip"
    path.write_bytes(archive(*members))
    library = Library(tmp_path / "data")
    with pytest.raises(LibraryError, match=message):
        library.add_local_game(path, console_id="jsnes-nes", registry=registry)
    assert library.load()["games"] == []
    assert not library.store.exists()


def test_corrupt_zip_is_not_stored(api_setup, tmp_path):
    path = tmp_path / "incomplete.zip"
    path.write_bytes(b"PK\x03\x04")
    with pytest.raises(LibraryError, match="corrupt or unreadable"):
        api_setup.add_uploaded_file(path)
    assert not api_setup.store.exists()


def test_compressed_and_decompressed_bounds(zipped_game, tmp_path, monkeypatch):
    monkeypatch.setattr(rom_archive, "MAX_ZIP_BYTES", zipped_game.stat().st_size - 1)
    with pytest.raises(LibraryError, match="compressed size limit"), rom_archive.game_file(zipped_game):
        pytest.fail("oversize archive should not produce a ROM")
    monkeypatch.setattr(rom_archive, "MAX_ZIP_BYTES", zipped_game.stat().st_size)
    monkeypatch.setattr(rom_archive, "MAX_ZIP_ROM_BYTES", len(ROM) - 1)
    with pytest.raises(LibraryError, match="uncompressed size limit"), rom_archive.game_file(zipped_game):
        pytest.fail("oversize inner file should not produce a ROM")


def test_wrong_console_is_rejected(zipped_game):
    with pytest.raises(LibraryError, match="contains a nes ROM, not a snes ROM"), rom_archive.game_file(zipped_game, "snes"):
        pytest.fail("ROM must not be presented to a mismatched console")



def test_legacy_zip_is_never_forwarded_to_the_emulator(zipped_game, registry):
    item = {"source": "local", "storedPath": str(zipped_game), "name": "Old entry", "sha256": sha(zipped_game.read_bytes())}
    with pytest.raises(LibraryError, match="import this ZIP again"):
        game_source(item, registry)
