"""Built-in, additive catalog entries for platforms the remote registry omits.

The pinned remote registry has NES and SNES only.  These entries are merged
into the catalog when the default registry is in use; they never alter the
remote index or its pinned SHA-256.  The N64 entry runs the real gopher64
binary in a Linux guest, with Xvfb and an HTTP frame/input player so Kiri's
``browser-local`` output has something to publish.
"""
from __future__ import annotations

import hashlib
import platform
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
_CHECKOUT_IMAGE_DIR = REPO / "examples" / "n64" / "image"
# Source checkouts keep the example beside the repository examples. Wheels ship
# the same build context as package data so registry listing works after install.
IMAGE_DIR = (_CHECKOUT_IMAGE_DIR if _CHECKOUT_IMAGE_DIR.is_dir()
             else Path(__file__).resolve().parent / "n64" / "image")

GOPHER64_VERSION = "1.2.4"
GOPHER64_REPO = "https://github.com/gopher64/gopher64"
N64_CONSOLE_ID = "gopher64-n64"
N64_CONTROLLER_ID = "n64-pad"
N64_PLATFORM = "n64"

# Downloaded from the gopher64 v1.2.4 release assets and verified locally
# (SHA-256 computed from the downloaded bytes, not copied from a webpage).
EMULATORS = {
    "aarch64": {
        "url": "https://github.com/gopher64/gopher64/releases/download/v1.2.4/gopher64-linux-aarch64",
        "sha256": "738390197d834093246d1055b578399c7935a873b855edf5a4a442c57012144b",
        "size": 55385392,
    },
    "x86_64": {
        "url": "https://github.com/gopher64/gopher64/releases/download/v1.2.4/gopher64-linux-x86_64",
        "sha256": "d8d342936d5178ec9eccf7e9d793ae11b8fae57c9b98481d65cc3542901d9ab3",
        "size": 60960792,
    },
}

# The N64 example game: Tortimer, an MIT-licensed homebrew by celerizer.
# Digest and size computed from the downloaded release bytes (item 193 booted
# it in gopher64).  Kitty never points to, bundles or suggests commercial ROMs;
# users can still load any file they own from their own disk.
N64_EXAMPLE_ID = "tortimer"
N64_EXAMPLE_NAME = "Tortimer"
N64_EXAMPLE_URL = "https://github.com/celerizer/Tortimer/releases/download/r1/Tortimer.z64"
N64_EXAMPLE_SHA256 = "fee3ad2e7e3bed2e60f2722c5cb828e8831a800a8a09013dff548f17651ae241"
N64_EXAMPLE_SIZE = 229376
N64_EXAMPLE_LICENSE = "MIT"
N64_EXAMPLE_SOURCE = "https://github.com/celerizer/Tortimer"


def emulator_asset(arch: str = "aarch64") -> dict:
    try:
        return dict(EMULATORS[arch])
    except KeyError as exc:
        raise ValueError(f"no pinned gopher64 build for {arch!r}") from exc


def _file_item(name: str) -> dict:
    path = IMAGE_DIR / name
    data = path.read_bytes()
    return {"path": f"consoles/{N64_CONSOLE_ID}/image/{name}",
            "sha256": hashlib.sha256(data).hexdigest(), "size": len(data),
            "localPath": str(path)}


def console_entry(arch: str = "aarch64") -> dict:
    emulator = emulator_asset(arch)
    source = {"url": emulator["url"], "sha256": emulator["sha256"],
              "maxBytes": 128 * 1024 ** 2}
    return {
        "kind": "console", "id": N64_CONSOLE_ID, "version": GOPHER64_VERSION,
        "publisher": "Game Composer", "name": f"gopher64 (N64, {arch})",
        "description": "Real gopher64 N64 emulator in a Linux guest; Xvfb frames served to the browser.",
        "license": "GPL-3.0",
        "licenseNote": "gopher64 is GPL-3.0. The emulator binary is fetched at run time and is not redistributed here.",
        "platform": N64_PLATFORM, "model": "Nintendo 64",
        "emulator": {"name": "gopher64", "version": GOPHER64_VERSION, "source": source,
                     "license": "GPL-3.0", "sourceUrl": GOPHER64_REPO},
        "supportedControls": ["a", "b", "z", "l", "r", "start", "dpad"],
        "tags": ["n64", "gopher64", "linux"],
        "buildContext": f"consoles/{N64_CONSOLE_ID}/image",
        "manifest": {
            "environment": {"os": "linux", "distribution": "ubuntu", "build": "./image",
                            "command": ["/usr/bin/env"], "args": [], "workingDir": "/gamecomposer", "env": {}},
            "emulator": {"source": source, "executable": "/usr/bin/python3",
                         "args": ["/opt/player/serve.py", "{game}", "{emulator}"]},
            "resources": {"cpus": 2, "memory": "1GiB"},
            "outputs": {"video": "browser-local", "audio": "none", "port": 8086},
        },
        "files": [_file_item(name) for name in ("Dockerfile", "serve.py", "player.html")],
        "verified": True,
    }


def controller_entry() -> dict:
    return {
        "kind": "controller", "id": N64_CONTROLLER_ID, "version": "1.0.0",
        "publisher": "Game Composer", "name": "N64-style pad",
        "description": "N64 buttons mapped onto standard browser gamepads; gopher64 reads them from X11.",
        "license": "MIT", "tags": ["n64", "gamepad"],
        "gamepads": 1,
        "buttons": ["a", "b", "z", "l", "r", "start", "dpad"],
        "defaultMapping": {N64_PLATFORM: {"a": "south", "b": "east", "z": "west", "l": "lb",
                                          "r": "rb", "start": "start", "dpad": "dpad"}},
        "keyboardFallback": {"a": "X", "b": "Z", "z": "S", "l": "Q", "r": "W",
                             "start": "Enter", "dpad": "Arrow keys"},
        "targets": ["south", "east", "west", "north", "start", "back", "dpad", "lb", "rb"],
        "files": [], "verified": True,
    }


def game_entry(arch: str = "aarch64") -> dict:
    """Registry-shaped descriptor for the open-licensed N64 example game."""
    return {"kind": "game", "id": N64_EXAMPLE_ID, "version": "1.0.0", "publisher": "celerizer",
            "name": N64_EXAMPLE_NAME, "description": "Tortimer for N64 \u2014 MIT homebrew.",
            "platform": N64_PLATFORM, "consoles": [N64_CONSOLE_ID], "license": N64_EXAMPLE_LICENSE,
            "sourceUrl": N64_EXAMPLE_SOURCE, "tags": ["n64", "homebrew", "open-license"],
            "rom": {"fileName": "Tortimer.z64", "bundled": False, "url": N64_EXAMPLE_URL,
                    "sha256": N64_EXAMPLE_SHA256, "size": N64_EXAMPLE_SIZE}, "files": []}


def entries(arch: str = "aarch64") -> list[dict]:
    return [console_entry(arch), controller_entry(), game_entry(arch)]


def merge(index: dict, arch: str | None = None) -> dict:
    """Return a copy of a registry index with N64 entries added once."""
    import copy
    arch = arch or ("aarch64" if platform.machine() in ("arm64", "aarch64") else "x86_64")

    result = copy.deepcopy(index)
    existing = {(entry.get("kind"), entry.get("id")) for entry in result.get("entries", [])}
    for entry in entries(arch):
        key = (entry["kind"], entry["id"])
        if key not in existing:
            result["entries"].append(entry)
            existing.add(key)
    return result


__all__ = ["N64_CONSOLE_ID", "N64_CONTROLLER_ID", "N64_PLATFORM", "N64_EXAMPLE_ID",
           "N64_EXAMPLE_URL", "N64_EXAMPLE_SHA256", "N64_EXAMPLE_SIZE", "N64_EXAMPLE_LICENSE", "emulator_asset", "console_entry", "controller_entry", "game_entry", "merge"]
