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
IMAGE_DIR = REPO / "examples" / "n64" / "image"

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

# The exact ROM asset the owner named; digest computed from the fetched bytes.
SM64_URL = ("https://github.com/jb1361/Super-Mario-64-AI/raw/development/"
            "Super%20Mario%2064%20(USA).z64")
SM64_SHA256 = "17ce077343c6133f8c9f2d6d6d9a4ab62c8cd2aa57c40aea1f490b4c8bb21d91"
SM64_SIZE = 8388608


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
    """Registry-shaped descriptor for the owner's game URL (catalog use only)."""
    return {"kind": "game", "id": "sm64-url", "name": "Super Mario 64 (USA)",
            "platform": N64_PLATFORM, "consoles": [N64_CONSOLE_ID], "license": "Unknown (user-provided URL)",
            "rom": {"fileName": "Super Mario 64 (USA).z64", "bundled": False, "url": SM64_URL,
                    "sha256": SM64_SHA256, "size": SM64_SIZE}, "files": []}


def entries(arch: str = "aarch64") -> list[dict]:
    return [console_entry(arch), controller_entry(), game_entry(arch)]


def merge(index: dict, arch: str | None = None) -> dict:
    """Return a copy of a registry index with N64 entries added once."""
    import copy
    arch = arch or ("aarch64" if platform.machine() in ("arm64", "aarch64") else "x86_64")
    from . import staging_catalog  # imported here to avoid a module-level cycle

    result = copy.deepcopy(index)
    existing = {(entry.get("kind"), entry.get("id")) for entry in result.get("entries", [])}
    for entry in entries(arch):
        key = (entry["kind"], entry["id"])
        if key not in existing:
            result["entries"].append(entry)
            existing.add(key)
    # The staged expansion is additive and never overwrites an existing id.
    return staging_catalog.merge(result)


__all__ = ["N64_CONSOLE_ID", "N64_CONTROLLER_ID", "N64_PLATFORM", "SM64_URL", "SM64_SHA256",
           "SM64_SIZE", "emulator_asset", "console_entry", "controller_entry", "game_entry", "merge"]
