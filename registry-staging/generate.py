"""Regenerate registry-staging/index.json and its local files from catalog-spec.json.

The output uses the same entry shape as the public registry (one ``kind`` field
per entry, every file pinned by path/size/SHA-256).  No ROM bytes are stored
here: every game is a pinned upstream URL + SHA-256, verified at fetch time.
Run:  python registry-staging/generate.py
"""
from __future__ import annotations

import hashlib
import json
import os
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
# The player markup is generated once from templates/_shared/player-shell by
# `node templates/_shared/player-shell/build.cjs`. This script only fills the
# console-specific placeholders, so no page is ever maintainer-edited twice.
SHELL = HERE.parent / "templates" / "_shared" / "player-shell"
PLAYER_TEMPLATE = (SHELL / "ejs-player.template.html").read_text(encoding="utf-8")
PLAYER_HOOK = (SHELL / "ejs-hook.js").read_text(encoding="utf-8")
PLAYER_CONFIGS = json.loads((SHELL / "registry-configs.json").read_text(encoding="utf-8"))
SPEC = json.loads((HERE / "catalog-spec.json").read_text(encoding="utf-8"))
CLONES = {
    "nesdev": Path(os.environ.get("GC_NESDB_CLONE", "")),
    "gbdev": Path(os.environ.get("GC_GBDB_CLONE", "")),
    "gbadev": Path(os.environ.get("GC_GBADB_CLONE", "")),
}
LOADER_URL = "https://cdn.emulatorjs.org/4.2.3/data/loader.js"
LOADER_SHA = "69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2"


def pin(path: Path) -> dict:
    data = path.read_bytes()
    rel = path.relative_to(HERE).as_posix()
    return {"path": rel, "size": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def saved(path: Path, text: str) -> dict:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return pin(path)


def svg_icon(name: str, platform: str) -> str:
    short = "".join(c if c.isalnum() else "-" for c in platform.upper())
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" '
            f'aria-label="{name}">\n'
            f'  <rect width="96" height="96" rx="12" fill="#141a24"/>\n'
            f'  <rect x="8" y="8" width="80" height="80" rx="8" fill="#22304a"/>\n'
            f'  <text x="48" y="54" text-anchor="middle" font-family="monospace" '
            f'font-size="20" fill="#dce7f7">{short[:7]}</text>\n</svg>\n')


def layout_svg(controller: dict) -> str:
    buttons = controller["buttons"]
    rects = []
    for n, button in enumerate(buttons):
        x = 16 + (n % 6) * 34
        y = 120 + (n // 6) * 34
        rects.append(f'  <rect x="{x}" y="{y}" width="26" height="26" rx="13" fill="#3b587f"/>'
                     f'<text x="{x + 13}" y="{y + 18}" text-anchor="middle" font-size="11" '
                     f'fill="#eaf1fb">{button[:3]}</text>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" role="img" '
            f'aria-label="{controller["name"]} layout">\n'
            '  <rect width="240" height="200" rx="16" fill="#151b26"/>\n'
            '  <rect x="60" y="72" width="120" height="52" rx="26" fill="#222d3d"/>\n'
            + "\n".join(rects) + "\n</svg>\n")


def player_html(console_id: str) -> str:
    """Render the shared Kitty player shell for one registry console."""
    cfg = PLAYER_CONFIGS[console_id]
    return (PLAYER_TEMPLATE
            .replace("__TITLE__", cfg["title"].replace("&", "&amp;"))
            .replace("__GAME__", cfg["game"].replace("&", "&amp;"))
            .replace("__CORE__", cfg["core"])
            .replace("__ID__", cfg["id"])
            .replace("__ARIA_LABEL__", cfg["ariaLabel"].replace("&", "&amp;"))
            .replace("__KEYMAP__", cfg["keymap"])
            .replace("__CONFIG_JSON__", cfg["configJson"])
            .replace("__HOOK_SCRIPT__", PLAYER_HOOK))

SERVE = '''"""Serve the local player, the pinned EmulatorJS loader and the mounted ROM."""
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
'''

DOCKERFILE = """FROM python:3.12-alpine@sha256:c5ba3deef00c7758561a0f03c26f44f10589263d40e732b8748e0d1f38f6dd89
COPY player.html serve.py /opt/player/
EXPOSE 8080
"""


def license_file(game: dict) -> dict:
    target = HERE / game["licenseFile"]
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.suffix == ".json":
        # The Homebrew Hub game.json is the authoritative licence statement.
        db, slug = game["id"].split("-", 1)[0], game["id"][3:]
        if db == "db" and slug:
            # Recover the original slug from the spec source URL.
            slug = game["licenseMetaSource"].split("/entries/")[1].split("/")[0]
            root = CLONES["nesdev"] if "/homebrew-db/" in game["licenseMetaSource"] else (
                CLONES["gbdev"] if "/gbdev/database/" in game["licenseMetaSource"] else CLONES["gbadev"])
            meta = root / "entries" / slug / "game.json"
            if meta.is_file():
                data = json.loads(meta.read_text(encoding="utf-8"))
            else:
                data = {"title": game["name"], "slug": slug, "gameLicense": game["license"],
                        "developer": game["publisher"], "source": game["licenseMetaSource"]}
        else:
            data = {"title": game["name"], "gameLicense": game["license"],
                    "developer": game["publisher"], "source": game["licenseMetaSource"]}
        data = {**data, "gameComposerLicenseNotice": {
            "license": game["license"], "licenseMetadataUrl": game["licenseMetaSource"],
            "canonicalRomUrl": game["url"], "sha256": game["sha256"], "size": game["size"]}}
        target.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    else:
        src = game.get("licenseMetaSource", "")
        candidates: list[str] = []
        if "raw.githubusercontent.com" in src:
            parts = src.split("/")
            if len(parts) > 7:
                candidates.append("/".join(parts[:7] + ["LICENSE"]))
        elif "github.com" in src and "/releases/" not in src:
            repo = src.rstrip("/")
            for branch in ("main", "master"):
                candidates.append(f"https://raw.githubusercontent.com/{repo.split('github.com/')[1]}/{branch}/LICENSE")
            candidates.append(repo + "/raw/master/LICENSE")
        text = None
        for license_url in candidates:
            try:
                text = urllib.request.urlopen(
                    urllib.request.Request(license_url, headers={"User-Agent": "game-composer-staging"}),
                    timeout=20).read().decode("utf-8", "replace")
                if len(text) >= 40:
                    break
            except Exception:
                text = None
            text = None
        if not text or len(text) < 40:
            text = (f"{game['name']} — {game['license']}\n\n"
                    f"Author: {game['publisher']}\nSource: {src}\n"
                    f"The upstream repository states {game['license']}; see the canonical source for the full text.\n\n"
                    f"ROM: {game['url']}\nSHA-256: {game['sha256']}\nSize: {game['size']} bytes\n")
        text = "\n".join(line.rstrip() for line in text.splitlines())
        target.write_text(f"Game Composer license notice\n\n{text}\n", encoding="utf-8")
    return pin(target)


def main() -> None:
    entries = []
    for console in SPEC["consoles"]:
        cid = console["id"]
        base = HERE / "consoles" / cid
        files = []
        files.append(saved(base / "icon.svg", svg_icon(console["name"], console["platform"])))
        files.append(saved(base / "image" / "Dockerfile", DOCKERFILE))
        files.append(saved(base / "image" / "serve.py", SERVE))
        files.append(saved(base / "image" / "player.html",
                           player_html(cid)))
        entries.append({
            "kind": "console", "id": cid, "version": console["version"], "publisher": "Game Composer",
            "name": console["name"],
            "description": f"{console['emulatorName']} for {console['platform'].upper()} in a Linux guest, served to the browser.",
            "license": console["license"], "licenseNote": console["licenseNote"],
            "platform": console["platform"], "model": console["model"],
            "emulator": {"name": console["emulatorName"], "version": "4.2.3",
                         "source": {"url": LOADER_URL, "sha256": LOADER_SHA, "maxBytes": 1048576},
                         "license": "GPL-3.0", "sourceUrl": "https://github.com/EmulatorJS/EmulatorJS"},
            "core": console["core"], "supportedControls": sorted(set(
                b for c in SPEC["controllers"] for p, m in c["defaultMapping"].items()
                if p == console["platform"] for b in m)),
            "tags": [console["platform"], "emulatorjs", "browser", console["core"]],
            "icon": {"path": f"consoles/{cid}/icon.svg",
                     "size": files[0]["size"], "sha256": files[0]["sha256"]},
            "buildContext": f"consoles/{cid}/image",
            "manifest": {
                "environment": {"os": "linux", "distribution": "alpine", "build": "./image",
                                "command": ["/usr/bin/env"], "args": [], "workingDir": "/gamecomposer", "env": {}},
                "emulator": {"source": {"url": LOADER_URL, "sha256": LOADER_SHA, "maxBytes": 1048576},
                             "executable": "/usr/local/bin/python",
                             "args": ["/opt/player/serve.py", "{game}"]},
                "resources": {"cpus": 1, "memory": "512MiB"},
                "outputs": {"video": "browser-local", "audio": "browser-local", "port": console["port"]},
            },
            "files": files, "verified": True,
        })

    for controller in SPEC["controllers"]:
        cid = controller["id"]
        layout = saved(HERE / "controllers" / cid / "layout.svg", layout_svg(controller))
        entry = {k: v for k, v in controller.items() if k not in ("core",)}
        entry["kind"] = "controller"
        entry["layout"] = {"path": layout["path"], "size": layout["size"], "sha256": layout["sha256"]}
        entry["files"] = [layout]
        entry["verified"] = True
        entries.append(entry)

    for game in SPEC["games"]:
        lic = license_file(game)
        entry = {
            "kind": "game", "id": game["id"], "version": game.get("version", "1.0.0"),
            "publisher": game["publisher"], "name": game["name"], "description": game["description"],
            "platform": game["platform"], "consoles": game["consoles"], "license": game["license"],
            "licenseFile": game["licenseFile"], "sourceUrl": game["sourceUrl"], "tags": game["tags"],
            "rom": {"fileName": game["fileName"], "bundled": False, "url": game["url"],
                    "sha256": game["sha256"], "size": game["size"]},
            "files": [lic], "size": game["size"], "verified": True,
        }
        entries.append(entry)

    index = {"schemaVersion": 1, "version": "expansion-staging-1",
             "description": "Additive staging catalog for EnzoVezzaro/game-composer-registry. Publish only with owner approval.",
             "entries": entries}
    (HERE / "index.json").write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {HERE / 'index.json'}: {len(entries)} entries")


if __name__ == "__main__":
    main()
