from __future__ import annotations

import http.server
import os
import socket
import subprocess
import threading
from pathlib import Path

import pytest

from gamecomposer import runtime
from gamecomposer.core import load

FIXTURE = Path(__file__).parent / "local-sources" / "gamecomposer.yml"
REPO = Path(__file__).parents[2]


def test_runtime_passes_output_port_to_container(monkeypatch, tmp_path):
    service = load(FIXTURE)["services"]["nes"]
    service["outputs"]["port"] = 8123
    calls = []
    info = {"NetworkSettings": {"Ports": {"8123/tcp": [{"HostPort": "43210"}]}}}
    inspections = iter((None, info))
    monkeypatch.setattr(runtime, "_inspect", lambda *_: next(inspections))
    monkeypatch.setattr(runtime, "_build_if_needed", lambda *_: "image")
    monkeypatch.setattr(runtime, "_wait_for_player", lambda *_: None)
    monkeypatch.setattr(runtime, "_run", lambda _base, *args, **_: (calls.append(args) or subprocess.CompletedProcess(args, 0, "", "")))
    runtime._run_service(("kiri",), FIXTURE.parent, tmp_path / "cache", "test-project", "nes", service)
    run_args = calls[0]
    env = [run_args[i + 1] for i, arg in enumerate(run_args[:-1]) if arg == "--env"]
    assert "GAMECOMPOSER_PORT=8123" in env
    assert "127.0.0.1::8123" in run_args


def test_shipped_serve_script_uses_environment_port():
    script = (REPO / "templates/03-nes-keyboard-first/image/serve.py").read_text()
    assert 'int(os.environ.get("GAMECOMPOSER_PORT", "8080"))' in script
    assert "if not 1 <= port <= 65535" in script
    assert 'ThreadingHTTPServer(("0.0.0.0", port), Player)' in script


def test_strict_readiness_fails_with_stage_and_transport_error(monkeypatch):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        dead_port = sock.getsockname()[1]
    sock.close()
    monkeypatch.setattr(runtime, "_PLAYER_READY_TIMEOUT", 0.05)
    monkeypatch.setattr(runtime, "_PLAYER_READY_INTERVAL", 0.001)
    with pytest.raises(runtime.RuntimeError_, match=r"player readiness.*(?:last error|no HTTP response received)"):
        runtime._wait_for_player(f"http://127.0.0.1:{dead_port}/", "nes (container start)")


def test_strict_readiness_succeeds_on_live_player():
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"player")

        def log_message(self, *_args):
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        runtime._wait_for_player(f"http://127.0.0.1:{server.server_port}/", "nes")
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)
