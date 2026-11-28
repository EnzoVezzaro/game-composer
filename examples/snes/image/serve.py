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
    def do_GET(self):
        if self.path not in routes:
            self.send_error(404)
            return
        path, content_type = routes[self.path]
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


ThreadingHTTPServer(("0.0.0.0", 8080), Player).serve_forever()
