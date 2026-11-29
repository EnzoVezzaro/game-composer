"""Serve only the player, emulator, license, and explicitly mounted cartridge."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import sys
import tempfile
from os import replace

root = Path(__file__).parent
emulator_source = Path(os.environ["GAMECOMPOSER_EMULATOR_SOURCE"])
routes = {"/": (root/"player.html","text/html"), "/jsnes.js": (emulator_source,"text/javascript"),
          "/license": (root/"JSNES-LICENSE","text/plain"), "/rom": (Path(sys.argv[1]),"application/octet-stream")}
save = Path("/gamecomposer/saves/checkpoint.json")
routes["/checkpoint"] = (save, "application/json")

class Player(BaseHTTPRequestHandler):
    def do_POST(self):
        if (self.path != "/checkpoint" or self.headers.get("X-Game-Composer") != "checkpoint"
                or self.headers.get("Origin") != "http://" + self.headers.get("Host", "")):
            self.send_error(403)
            return
        length = self.headers.get("Content-Length", "")
        if not length.isdecimal() or not 1 <= int(length) <= 4_000_000:
            self.send_error(413)
            return
        data = self.rfile.read(int(length))
        if len(data) != int(length):
            self.send_error(400)
            return
        with tempfile.NamedTemporaryFile(dir=save.parent, delete=False) as temp:
            temp.write(data)
        replace(temp.name, save)
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path not in routes:
            self.send_error(404)
            return
        path, mime = routes[self.path]
        try:
            data = path.read_bytes()
        except OSError:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

port = int(os.environ.get("GAMECOMPOSER_PORT", "8080"))
if not 1 <= port <= 65535:
    raise ValueError("GAMECOMPOSER_PORT must be between 1 and 65535")
ThreadingHTTPServer(("0.0.0.0", port), Player).serve_forever()
