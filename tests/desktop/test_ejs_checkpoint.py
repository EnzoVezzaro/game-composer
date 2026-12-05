"""Exercise the generated EmulatorJS server against disposable save mounts."""
import hashlib
import http.client
import importlib.util
from pathlib import Path
from threading import Thread

import pytest


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "templates/_shared/player-shell/emulatorjs-serve.py"
SPEC = importlib.util.spec_from_file_location("emulatorjs_serve", SOURCE)
SERVER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(SERVER)
STATE = b"synthetic emulator state"
SLOT = "/checkpoint/snes9x/1"


@pytest.fixture
def player(tmp_path):
    with SERVER.ThreadingHTTPServer(("127.0.0.1", 0), SERVER.Player) as server:
        server.rom = tmp_path / "fixture.sfc"
        server.rom.write_bytes(b"fixture cartridge")
        server.save_dir = tmp_path / "world-one"
        server.assets = {}
        thread = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join()


def request(server, method="GET", path=SLOT, data=None, origin=None):
    host, port = server.server_address
    conn = http.client.HTTPConnection(host, port, timeout=3)
    headers = {"X-Game-Composer": "checkpoint"}
    if method == "POST":
        headers.update({"Content-Type": "application/octet-stream", "Origin": origin or f"http://{host}:{port}"})
    try:
        conn.request(method, path, body=data, headers=headers)
        response = conn.getresponse()
        return response.status, response.getheader("X-Kitty-Checkpoint"), response.read()
    finally:
        conn.close()


def test_checkpoint_isolated_by_world_core_rom_and_slot(player, tmp_path):
    assert request(player) == (404, "1", b"")
    assert request(player, "POST", data=STATE) == (204, "1", b"")
    assert request(player) == (200, "1", STATE)
    assert request(player, path="/checkpoint/snes9x/2") == (404, "1", b"")
    assert request(player, path="/checkpoint/bsnes/1") == (404, "1", b"")
    rom = player.rom
    player.rom = tmp_path / "other.sfc"
    player.rom.write_bytes(b"other cartridge")
    assert request(player) == (404, "1", b"")
    player.rom = rom
    player.save_dir = tmp_path / "world-two"
    assert request(player) == (404, "1", b"")


def test_failed_write_preserves_previous_bytes_and_damaged_file_is_rejected(player, monkeypatch):
    assert request(player, "POST", data=STATE) == (204, "1", b"")
    save, = player.save_dir.rglob("slot-1.state")
    previous = save.read_bytes()
    assert previous.endswith(hashlib.sha256(STATE).digest() + STATE)

    def fail_replace(*_args):
        raise OSError("fixture write failure")

    with monkeypatch.context() as patch:
        patch.setattr(SERVER.os, "replace", fail_replace)
        assert request(player, "POST", data=b"replacement") == (500, "1", b"")
    assert list(save.parent.iterdir()) == [save]
    assert save.read_bytes() == previous
    save.write_bytes(previous[:-1])
    assert request(player) == (422, "1", b"")


def test_checkpoint_browser_write_requires_same_origin(player):
    assert request(player, "POST", data=STATE, origin="http://localhost:9001") == (403, "1", b"")
    assert request(player) == (404, "1", b"")
