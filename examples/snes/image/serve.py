"""Serve an EmulatorJS player and store its checkpoints in the world save mount."""
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import hashlib
import os
import re
import sys
import tempfile


CHECKPOINT_ROUTE = re.compile(r"/checkpoint/([a-z0-9_-]{1,40})/([1-9])")
LOOPBACK_HOST = re.compile(r"(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]{1,5})?")
CHECKPOINT_FORMAT = b"KITTY-EJS-1\n"
MAX_CHECKPOINT_BYTES = 32 * 1024 * 1024
DIGEST_BYTES = hashlib.sha256().digest_size


@lru_cache(maxsize=1)
def rom_digest(rom):
    digest = hashlib.sha256()
    with rom.open("rb") as stream:
        for chunk in iter(lambda: stream.read(128 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


class Player(BaseHTTPRequestHandler):
    def _respond(self, status, data=b"", *, content_type="application/octet-stream", checkpoint=False, head=False):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        if checkpoint:
            self.send_header("X-Kitty-Checkpoint", "1")
            self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if data and not head:
            self.wfile.write(data)

    def _asset(self, *, head=False):
        route = self.server.assets.get(self.path)
        if route is None:
            self.send_error(404)
            return
        path, content_type = route
        try:
            with path.open("rb") as stream:
                size = os.fstat(stream.fileno()).st_size
                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(size))
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                if not head:
                    while chunk := stream.read(128 * 1024):
                        self.wfile.write(chunk)
        except FileNotFoundError:
            self.send_error(404)

    def _checkpoint_path(self, match):
        host = self.headers.get("Host", "")
        origin = self.headers.get("Origin")
        if (not LOOPBACK_HOST.fullmatch(host)
                or self.headers.get("X-Game-Composer") != "checkpoint"
                or (origin is not None and origin != f"http://{host}")
                or (self.command == "POST" and origin is None)):
            self._respond(403, checkpoint=True)
            return None
        if self.server.save_dir is None:
            self._respond(503, checkpoint=True)
            return None
        core, slot = match.groups()
        save_root = self.server.save_dir.resolve()
        path = save_root / "emulatorjs" / core / rom_digest(self.server.rom) / f"slot-{slot}.state"
        if path.resolve() != path:
            self._respond(403, checkpoint=True)
            return None
        return path

    def do_HEAD(self):
        self._asset(head=True)

    def do_GET(self):
        match = CHECKPOINT_ROUTE.fullmatch(self.path)
        if not match:
            self._asset()
            return
        try:
            path = self._checkpoint_path(match)
            if path is None:
                return
            with path.open("rb") as stream:
                header = stream.read(len(CHECKPOINT_FORMAT))
                digest = stream.read(DIGEST_BYTES)
                data = stream.read(MAX_CHECKPOINT_BYTES + 1)
        except FileNotFoundError:
            self._respond(404, checkpoint=True)
            return
        except OSError:
            self._respond(500, checkpoint=True)
            return
        if (header != CHECKPOINT_FORMAT or not 0 < len(data) <= MAX_CHECKPOINT_BYTES
                or digest != hashlib.sha256(data).digest()):
            self._respond(422, checkpoint=True)
            return
        self._respond(200, data, checkpoint=True)

    def do_POST(self):
        match = CHECKPOINT_ROUTE.fullmatch(self.path)
        if not match:
            self.send_error(404)
            return
        try:
            path = self._checkpoint_path(match)
            if path is None:
                return
            length = self.headers.get("Content-Length", "")
            if not re.fullmatch(r"[0-9]{1,9}", length) or int(length) == 0:
                self._respond(400, checkpoint=True)
                return
            size = int(length)
            if size > MAX_CHECKPOINT_BYTES:
                self._respond(413, checkpoint=True)
                return
            if self.headers.get_content_type() != "application/octet-stream":
                self._respond(415, checkpoint=True)
                return
            data = self.rfile.read(size)
            if len(data) != size:
                self._respond(400, checkpoint=True)
                return
            path.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
                pending = Path(stream.name)
                try:
                    stream.write(CHECKPOINT_FORMAT)
                    stream.write(hashlib.sha256(data).digest())
                    stream.write(data)
                    stream.flush()
                    os.fsync(stream.fileno())
                    os.replace(pending, path)
                finally:
                    pending.unlink(missing_ok=True)
        except OSError:
            self._respond(500, checkpoint=True)
            return
        self._respond(204, checkpoint=True)


def main():
    root = Path(__file__).parent
    port = int(os.environ.get("GAMECOMPOSER_PORT", "8080"))
    if not 1 <= port <= 65535:
        raise ValueError("GAMECOMPOSER_PORT must be between 1 and 65535")
    rom = Path(sys.argv[1])
    save_dir = os.environ.get("GAMECOMPOSER_SAVE_DIR")
    with ThreadingHTTPServer(("0.0.0.0", port), Player) as server:
        server.rom = rom
        server.save_dir = Path(save_dir) if save_dir else None
        server.assets = {
            "/": (root / "player.html", "text/html; charset=utf-8"),
            "/emulator.js": (Path(os.environ["GAMECOMPOSER_EMULATOR_SOURCE"]), "text/javascript; charset=utf-8"),
            "/rom": (rom, "application/octet-stream"),
        }
        server.serve_forever()


if __name__ == "__main__":
    main()
