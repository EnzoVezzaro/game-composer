"""Run gopher64 in Xvfb and publish real frames and input over HTTP.

This is the Linux-guest player for the built-in N64 console. It deliberately
claims only what it does: X11 video frames captured from the emulator window
and X11 key events delivered to that window. Audio is not captured and save
state is not asserted by this server.
"""
from __future__ import annotations

import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).parent
DISPLAY = ":99"
FRAME = Path("/tmp/gamecomposer-frame.jpg")
KEYS = {
    "a": "a", "b": "b", "z": "z", "l": "l", "r": "r", "start": "Return",
    "dpad": "Up", "up": "Up", "down": "Down", "left": "Left", "right": "Right",
}

state = {"pid": None, "window": None, "frames": 0, "launchedAt": 0, "error": None}
lock = threading.Lock()
environment = {**os.environ, "DISPLAY": DISPLAY}
processes: list[subprocess.Popen] = []


def run(command, *, check=False, capture=False):
    result = subprocess.run(command, env=environment, capture_output=capture, text=True, timeout=30)
    if check and result.returncode:
        raise RuntimeError(f"{command} failed ({result.returncode}): {result.stderr}")
    return result


def launch(rom: str, emulator: str) -> None:
    if not Path(rom).is_file():
        raise RuntimeError(f"ROM is missing: {rom}")
    if not Path(emulator).is_file():
        raise RuntimeError(f"emulator binary is missing: {emulator}")
    binary = Path(tempfile.gettempdir()) / "gopher64"
    shutil.copyfile(emulator, binary)
    binary.chmod(0o755)
    processes.append(subprocess.Popen(["Xvfb", DISPLAY, "-screen", "0", "640x480x24", "-nolisten", "tcp"],
                                      env=environment, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT))
    time.sleep(1)
    # Xvfb has no hardware Vulkan surface; Mesa's lavapipe ICD does implement
    # VK_KHR_surface, which gopher64 requires to create its SDL window.
    guest_env = {**environment, "SDL_VIDEODRIVER": "x11", "SDL_AUDIODRIVER": "dummy",
                 "VK_ICD_FILENAMES": "/usr/share/vulkan/icd.d/lvp_icd.json"}
    log = open("/tmp/gopher64.log", "w", buffering=1)
    process = subprocess.Popen([str(binary), rom], env=guest_env, cwd="/gamecomposer/user",
                               stdout=log, stderr=subprocess.STDOUT)
    processes.append(process)
    with lock:
        state.update(pid=process.poll() is None and process.pid or None, launchedAt=int(time.time()), error=None)


def find_window():
    for _ in range(60):
        result = subprocess.run(["xdotool", "search", "--onlyvisible", "--name", "."],
                                env=environment, capture_output=True, text=True, timeout=10)
        ids = [line for line in result.stdout.splitlines() if line.strip().isdigit()]
        if ids:
            return ids[-1]
        time.sleep(0.5)
    return None


def capture():
    while True:
        try:
            temporary = FRAME.with_name("frame.next.jpg")
            run(["import", "-window", "root", "-display", DISPLAY, str(temporary)], check=True)
            os.replace(temporary, FRAME)
            with lock:
                state["frames"] += 1
                need_window = state["window"] is None
            if need_window:
                window = find_window()
                with lock:
                    state["window"] = window
        except Exception as exc:  # keep serving the last good frame
            print(f"capture error: {exc}", flush=True)
            with lock:
                state["error"] = str(exc)
        time.sleep(0.25)


class Player(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _send(self, code, body: bytes, mime: str):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        route = self.path.split("?", 1)[0]  # the player cache-busts with ?t=<ms>
        if route in ("/", "/index.html"):
            self._send(200, (ROOT / "player.html").read_bytes(), "text/html; charset=utf-8")
        elif route == "/frame.jpg":
            if FRAME.is_file():
                self._send(200, FRAME.read_bytes(), "image/jpeg")
            else:
                self.send_error(503, "no frame yet")
        elif route == "/status":
            with lock:
                body = dict(state)
            self._send(200, json.dumps(body).encode(), "application/json")
        else:
            self.send_error(404)

    def do_POST(self):
        if self.path.split("?", 1)[0] != "/input":
            self.send_error(404)
            return
        length = self.headers.get("Content-Length", "")
        if not length.isdecimal() or int(length) > 4096:
            self.send_error(413)
            return
        try:
            payload = json.loads(self.rfile.read(int(length)))
        except json.JSONDecodeError:
            self.send_error(400)
            return
        key = str(payload.get("key", "")).lower()
        if key not in KEYS or not state["window"]:
            self.send_error(400, "unknown key or no emulator window")
            return
        result = run(["xdotool", "key", "--window", state["window"], KEYS[key]], capture=True)
        self._send(200, json.dumps({"ok": result.returncode == 0, "key": key,
                                    "x11": KEYS[key], "window": state["window"]}).encode(),
                   "application/json")

    def log_message(self, fmt, *args):
        print("player: " + fmt % args, flush=True)


def stop(*_):
    for process in reversed(processes):
        if process.poll() is None:
            process.terminate()
    raise SystemExit(0)


if __name__ == "__main__":
    rom, emulator = sys.argv[1], sys.argv[2]
    launch(rom, emulator)
    signal.signal(signal.SIGTERM, stop)
    threading.Thread(target=capture, daemon=True).start()
    port = int(os.environ.get("GAMECOMPOSER_PORT", "8080"))
    print(f"gopher64 player: rom={rom} emulator={emulator} port={port} status=starting", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Player).serve_forever()
