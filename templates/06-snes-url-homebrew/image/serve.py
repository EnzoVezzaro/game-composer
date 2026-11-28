"""Serve the local player and the manifest-mounted emulator and ROM assets."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import sys

root = Path(__file__).parent
emulator = Path(os.environ["GAMECOMPOSER_EMULATOR_SOURCE"])
rom = Path(sys.argv[1])
routes = {
    "/": (root / "player.html", "text/html; charset=utf-8"),
    "/emulator.js": (emulator, "text/javascript; charset=utf-8"),
    "/rom": (rom, "application/octet-stream"),
}


class Player(BaseHTTPRequestHandler):
    def _route(self):
        if self.path not in routes:
            self.send_error(404)
            return None
        path, content_type = routes[self.path]
        if not path.is_file():
            self.send_error(404)
            return None
        return path, content_type

    def do_HEAD(self):
        # EmulatorJS probes the game URL with HEAD to seed its ROM browser cache.
        route = self._route()
        if route is None:
            return
        path, content_type = route
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(path.stat().st_size))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()

    def do_GET(self):
        route = self._route()
        if route is None:
            return
        path, content_type = route
        try:
            data = path.read_bytes()
        except OSError:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)


port = int(os.environ.get("GAMECOMPOSER_PORT", "8080"))
if not 1 <= port <= 65535:
    raise ValueError("GAMECOMPOSER_PORT must be between 1 and 65535")
ThreadingHTTPServer(("0.0.0.0", port), Player).serve_forever()
