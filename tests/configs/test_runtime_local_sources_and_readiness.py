from __future__ import annotations

import http.server
import subprocess
import threading
import time
from pathlib import Path

from gamecomposer import runtime
from gamecomposer.core import load


FIXTURE = Path(__file__).parent / "local-sources" / "gamecomposer.yml"


def test_local_sources_load_and_mount_without_url_download(monkeypatch, tmp_path):
    project = load(FIXTURE)
    service = project["services"]["nes"]
    commands = []
    info = {
        "NetworkSettings": {"Ports": {"8080/tcp": [{"HostPort": "43210"}]}},
        "Config": {"Labels": {}},
        "State": {"Status": "running"},
    }
    inspections = iter((None, info))

    monkeypatch.setattr(runtime, "_inspect", lambda *_args: next(inspections))
    monkeypatch.setattr(runtime, "_build_if_needed", lambda *_args: "fixture-image")
    monkeypatch.setattr(runtime, "_wait_for_player", lambda *_args: None)

    def fake_run(_base, *args, **_kwargs):
        commands.append(args)
        return subprocess.CompletedProcess(args, 0, "", "")

    monkeypatch.setattr(runtime, "_run", fake_run)

    result = runtime._run_service(("kiri",), FIXTURE.parent, tmp_path / "cache", "test-project", "nes", service)

    run_args = next(args for args in commands if args[0] == "run")
    mounts = [run_args[index + 1] for index, value in enumerate(run_args[:-1]) if value == "--mount"]
    assert any("/assets/emulator.js" in mount and "dst=/gamecomposer/emulator/emulator.js" in mount for mount in mounts)
    assert any("/assets/game.nes" in mount and "dst=/gamecomposer/game/game.nes" in mount for mount in mounts)
    assert not any("download" in " ".join(map(str, args)).lower() for args in commands)
    assert result.endswith("http://127.0.0.1:43210/")


def test_up_waits_for_delayed_http_player_readiness(monkeypatch, tmp_path):
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"ready")

        def log_message(self, *_args):
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler, bind_and_activate=False)
    server.server_bind()
    port = server.server_address[1]
    thread = threading.Thread(target=lambda: (time.sleep(0.4), server.server_activate(), server.serve_forever()), daemon=True)
    thread.start()

    project = load(FIXTURE)
    service = project["services"]["nes"]
    info = {
        "NetworkSettings": {"Ports": {"8080/tcp": [{"HostPort": str(port)}]}},
        "Config": {"Labels": {}},
        "State": {"Status": "running"},
    }
    inspections = iter((None, info))
    monkeypatch.setattr(runtime, "_inspect", lambda *_args: next(inspections))
    monkeypatch.setattr(runtime, "_build_if_needed", lambda *_args: "fixture-image")
    monkeypatch.setattr(runtime, "_run", lambda _base, *args, **_kwargs: subprocess.CompletedProcess(args, 0, "", ""))

    started = time.monotonic()
    try:
        result = runtime._run_service(("kiri",), FIXTURE.parent, tmp_path / "cache", "test-project", "nes", service)
        elapsed = time.monotonic() - started
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)

    assert elapsed >= 0.3
    assert result.endswith(f"http://127.0.0.1:{port}/")
