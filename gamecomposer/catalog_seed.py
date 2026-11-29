"""Additive seed data for the *local* SQLite catalog.

The public registry (pinned at ``ecdb90a4``, tag 2026.11.29) ships 15 consoles,
38 games, 14 controllers and 10 templates; ``local_catalog.py`` adds the N64
trio at read time.  This module adds enough entries to the user's local catalog
(the SQLite source of truth introduced for item 189) to reach ten of each kind.
It never edits the remote index, never pushes anything, and writes only through
``Library``, which stores every entry in ``catalog.sqlite3``.

Provenance is recorded for every entry:

* registry entries keep ``provenance="registry"``;
* saved console/controller configurations keep ``provenance="config"`` and a
  ``baseId`` that resolves back to a real registry console/controller, so they
  compose and launch exactly like the base item;
* the ten games are original synthetic homebrew ROM files from
  ``tests/catalog_seed/assets``.  They are added through the real upload
  code path, so ``provenance="upload"``, and each carries its own SHA-256,
  byte size, stored copy and ``addedAt``.  No licence check is needed for a
  user-local file (owner decision), and no third-party bytes are copied.

Existing entries are kept: installation is idempotent and additive.

The separate ``install_expansion`` installs the staged ``registry-staging``
catalog (real consoles, games and controllers from open homebrew) through the
same Library/SQLite API; it never calls ``install`` or removes an entry.
"""
from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ASSETS = REPO / "tests" / "catalog_seed" / "assets"

# Ten distinct, pinned local ROM files.  Digests are computed from the files so
# the catalogue always matches the bytes actually stored in the content store.
GAME_SPECS = [
    {"name": f"Composer Test Cart {n:02d}", "file": f"composer-test-cart-{n:02d}.nes",
     "consoleId": "jsnes-nes", "license": "Original synthetic homebrew (no licence needed)"}
    for n in range(1, 11)
]

# (name, baseId, settings). Configurations resolve to a real registry console.
CONSOLE_SPECS = [
    ("NES — low power", "jsnes-nes", {"cpus": 1, "memory": "128MiB", "network": "none"}),
    ("NES — high memory", "jsnes-nes", {"cpus": 2, "memory": "512MiB"}),
    ("NES — custom port", "jsnes-nes", {"port": 8087}),
    ("SNES — low power", "emulatorjs-snes", {"cpus": 1, "memory": "256MiB"}),
    ("SNES — bridged", "emulatorjs-snes", {"cpus": 2, "network": "bridge"}),
    ("N64 — two cores", "gopher64-n64", {"cpus": 2, "memory": "1GiB"}),
    ("N64 — fast", "gopher64-n64", {"cpus": 4, "memory": "2GiB", "port": 8088}),
]
CONSOLE_REGISTRY_IDS = ("jsnes-nes", "emulatorjs-snes", "gopher64-n64")

# (name, baseId, gamepads, mapping). Configurations resolve to a real registry controller.
CONTROLLER_SPECS = [
    ("NES pad — keyboard", "nes-pad", 0, {"a": "south", "b": "east"}),
    ("NES pad — two players", "nes-pad", 2, {"start": "start"}),
    ("SNES pad — six button", "snes-pad", 2, {"x": "west", "y": "north"}),
    ("SNES pad — keyboard", "snes-pad", 0, {"l": "lb", "r": "rb"}),
    ("Keyboard — NES", "keyboard", 0, {"dpad": "dpad"}),
    ("N64 pad — two players", "n64-pad", 2, {"z": "west", "l": "lb"}),
]
CONTROLLER_REGISTRY_IDS = ("nes-pad", "snes-pad", "keyboard", "n64-pad")

TARGET_COUNTS = {"console": 10, "game": 10, "controller": 10}
PROVENANCE_ALLOWED = {"registry", "config", "url", "upload", "file"}


def game_assets() -> list[dict]:
    """Descriptors for the ten ROM files, including their pinned digests."""
    import hashlib
    result = []
    for spec in GAME_SPECS:
        path = ASSETS / spec["file"]
        data = path.read_bytes()
        result.append({**spec, "path": str(path), "sha256": hashlib.sha256(data).hexdigest(),
                       "size": len(data), "provenance": "upload", "kind": "game"})
    return result


def _find(items: list[dict], key: str, value) -> dict | None:
    for item in items:
        if item.get(key) == value:
            return item
    return None


def install(library, registry) -> dict:
    """Add every seed entry through the real Library API; return the installed items.

    ``library`` is a ``gamecomposer.library.Library`` and ``registry`` a
    ``Registry``.  Every call writes through ``CatalogDB.sync_snapshot``, so
    the SQLite catalog is authoritative for all of the resulting rows.
    """
    snapshot = library.load()
    installed: dict[str, list[dict]] = {"consoles": [], "games": [], "controllers": []}

    for identifier in CONSOLE_REGISTRY_IDS:
        existing = _find(snapshot["consoles"], "id", identifier)
        item = existing or library.add_from_registry(registry, "console", identifier)
        if not existing:
            descriptor = registry.entry("console", identifier)
            item = {**item, "kind": "console", "platform": descriptor["platform"],
                    "model": descriptor.get("model", ""), "license": descriptor.get("license"),
                    "sourceUrl": (descriptor.get("emulator") or {}).get("sourceUrl")}
            library._replace("consoles", item)
        installed["consoles"].append(item)
    for name, base_id, settings in CONSOLE_SPECS:
        existing = _find(snapshot["consoles"], "name", name)
        item = existing or library.add_console_config(registry, base_id=base_id, name=name, settings=settings)
        installed["consoles"].append(item)

    for spec in game_assets():
        existing = _find(snapshot["games"], "name", spec["name"])
        item = existing or library.add_uploaded_file(
            spec["path"], kind="game", name=spec["name"],
            console_id=spec["consoleId"], registry=registry)
        installed["games"].append(item)

    for identifier in CONTROLLER_REGISTRY_IDS:
        existing = _find(snapshot["controllers"], "id", identifier)
        item = existing or library.add_from_registry(registry, "controller", identifier)
        if not existing:
            descriptor = registry.entry("controller", identifier)
            item = {**item, "kind": "controller",
                    "platform": sorted(descriptor.get("defaultMapping", {}))[0],
                    "defaultMapping": descriptor.get("defaultMapping", {}),
                    "buttons": descriptor.get("buttons", []), "gamepads": descriptor.get("gamepads", 1)}
            library._replace("controllers", item)
        installed["controllers"].append(item)
    for name, base_id, gamepads, mapping in CONTROLLER_SPECS:
        existing = _find(snapshot["controllers"], "name", name)
        item = existing or library.add_controller_config(
            registry, base_id=base_id, name=name, gamepads=gamepads, mapping=mapping)
        installed["controllers"].append(item)

    return installed


# ---------------------------------------------------------------- expansion
# The staged catalog (registry-staging/index.json) adds real consoles, games
# and controllers from the expansion audit.  It is installed through the same
# Library/SQLite API and never changes or removes an existing entry.
EXPANSION_INDEX = REPO / "registry-staging" / "index.json"


def expansion_specs() -> dict:
    """Consoles, games and controllers from the staged, registry-shaped index."""
    import json
    index = json.loads(EXPANSION_INDEX.read_text(encoding="utf-8"))
    return {kind: [entry for entry in index["entries"] if entry["kind"] == kind]
            for kind in ("console", "game", "controller")}


def install_expansion(library, registry, *, fetcher=None) -> dict:
    """Add every staged entry through the real Library API; return installed items.

    Games are pinned by upstream URL + SHA-256 and fetched with
    ``Library.add_from_url`` (which verifies the bytes before storing them).
    A ``fetcher`` may be supplied by tests or offline installs; it must return
    the exact bytes of the pinned URL.  Existing entries are never replaced.
    """
    specs = expansion_specs()
    snapshot = library.load()
    installed: dict[str, list[dict]] = {"consoles": [], "games": [], "controllers": []}

    for entry in specs["console"]:
        existing = _find(snapshot["consoles"], "id", entry["id"])
        item = existing or library.add_from_registry(registry, "console", entry["id"])
        if not existing:
            item = {**item, "kind": "console", "platform": entry["platform"],
                    "model": entry.get("model", ""), "license": entry.get("license"),
                    "core": entry.get("core"), "sourceUrl": (entry.get("emulator") or {}).get("sourceUrl"),
                    "registryVersion": entry.get("version")}
            library._replace("consoles", item)
        installed["consoles"].append(item)

    for entry in specs["game"]:
        existing = _find(snapshot["games"], "id", entry["id"])
        rom = entry["rom"]
        if existing:
            item = existing
        else:
            item = library.add_from_url(
                rom["url"], kind="game", name=entry["name"],
                console_id=entry["consoles"][0], registry=registry,
                sha256=rom["sha256"], size=rom.get("size"),
                license=entry.get("license"), fetcher=fetcher,
                notes=f"Registry-staging entry {entry['id']}; source {entry.get('sourceUrl')}")
            if item["id"] != entry["id"]:
                # Same digest as an existing entry: keep the original, do not duplicate.
                item = {**item, "stagingId": entry["id"]}
        installed["games"].append(item)

    for entry in specs["controller"]:
        existing = _find(snapshot["controllers"], "id", entry["id"])
        item = existing or library.add_from_registry(registry, "controller", entry["id"])
        if not existing:
            item = {**item, "kind": "controller",
                    "platform": sorted(entry.get("defaultMapping", {}))[0],
                    "defaultMapping": entry.get("defaultMapping", {}),
                    "buttons": entry.get("buttons", []), "gamepads": entry.get("gamepads", 1),
                    "license": entry.get("license"), "virtual": bool(entry.get("virtual")),
                    "registryVersion": entry.get("version")}
            library._replace("controllers", item)
        installed["controllers"].append(item)

    return installed


__all__ = ["ASSETS", "GAME_SPECS", "CONSOLE_SPECS", "CONSOLE_REGISTRY_IDS",
           "CONTROLLER_SPECS", "CONTROLLER_REGISTRY_IDS", "TARGET_COUNTS",
           "PROVENANCE_ALLOWED", "EXPANSION_INDEX", "game_assets", "install",
           "expansion_specs", "install_expansion"]
