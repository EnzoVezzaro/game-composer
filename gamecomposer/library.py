"""The user's local library: "My consoles", "My games" and controllers.

Stored in the user data folder as ``library.json`` plus a content-addressed
``library/files/`` store.  Registry items are stored by id.  The user can add
any game file or folder from their own disk: it is copied into the data
folder, hashed with SHA-256 for integrity, and never uploaded anywhere.

Consoles and controllers can also be saved as *configurations*: a registry
console or controller (``baseId``) plus the settings the manifest schema
supports (resources, port and network for a console; gamepads and button
mapping for a controller).  ``resolve_parts`` turns a saved configuration back
into the registry id and overrides that ``preview.compose`` takes.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import shutil
import tempfile
import time
from dataclasses import dataclass, field
from pathlib import Path

from .registry import Registry, RegistryError, data_dir

SECTIONS = {"console": "consoles", "game": "games", "controller": "controllers"}
EDITABLE_GAME_FIELDS = {"name", "consoleId", "favorite", "lastPlayedAt", "notes", "coverPath"}
# File types picked up when a whole folder is imported.
GAME_SUFFIXES = {".nes", ".fds", ".sfc", ".smc", ".gb", ".gbc", ".gba", ".md", ".gen", ".sms", ".gg",
                 ".n64", ".z64", ".v64", ".nds", ".iso", ".cue", ".chd", ".pce", ".a26", ".zip", ".7z"}
COVER_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
MEMORY = re.compile(r"^[1-9][0-9]*(Ki|Mi|Gi|Ti|K|M|G|T)?B?$")
MAPPING_TARGET = re.compile(r"^[a-zA-Z0-9._-]{1,32}$")
NETWORK_MODES = ("none", "bridge")
CONSOLE_SETTINGS = ("cpus", "memory", "port", "network")
EDITABLE_CONFIG_FIELDS = {"console": {"name", "baseId", "settings", "favorite"},
                          "controller": {"name", "baseId", "gamepads", "mapping", "favorite"}}
MAX_GAME_BYTES = 16 * 1024 ** 3
MAX_COVER_BYTES = 20 * 1024 ** 2
CHUNK = 1024 * 1024


class LibraryError(ValueError):
    pass


def _empty() -> dict:
    return {"schemaVersion": 1, "consoles": [], "games": [], "controllers": []}


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(CHUNK), b""):
            digest.update(chunk)
    return digest.hexdigest()


def safe_file_name(name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", name).strip(".-") or "game.bin"
    return cleaned[:120]


@dataclass
class Library:
    root: Path = field(default_factory=data_dir)

    @property
    def path(self) -> Path:
        return Path(self.root) / "library.json"

    @property
    def store(self) -> Path:
        return Path(self.root) / "library" / "files"

    # ---------------------------------------------------------- storage
    def load(self) -> dict:
        if not self.path.is_file():
            return _empty()
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise LibraryError(f"library file is unreadable: {self.path}: {exc}") from exc
        if not isinstance(data, dict) or data.get("schemaVersion") != 1:
            raise LibraryError(f"library file has an unknown format: {self.path}")
        return {**_empty(), **data}

    def _save(self, data: dict) -> dict:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile("w", dir=self.path.parent, delete=False, encoding="utf-8") as temp:
            json.dump(data, temp, indent=2)
        os.replace(temp.name, self.path)
        return data

    def _replace(self, section: str, item: dict) -> dict:
        data = self.load()
        items = [i for i in data[section] if i["id"] != item["id"]]
        self._save({**data, section: [*items, item]})
        return item

    def _store_copy(self, source: Path, max_bytes: int) -> tuple[Path, str, int]:
        size = source.stat().st_size
        if size == 0 or size > max_bytes:
            raise LibraryError(f"{source.name}: file must be between 1 byte and {max_bytes} bytes")
        digest = file_sha256(source)
        target = self.store / digest[:2] / digest / safe_file_name(source.name)
        if not target.is_file() or file_sha256(target) != digest:
            target.parent.mkdir(parents=True, exist_ok=True)
            temp = target.with_name(target.name + ".part")
            shutil.copyfile(source, temp)
            os.replace(temp, target)
        return target, digest, size

    # ------------------------------------------------------------- adds
    def add_from_registry(self, registry: Registry, kind: str, entry_id: str, *, favorite: bool = True) -> dict:
        if kind not in SECTIONS:
            raise LibraryError(f"only consoles, games and controllers go in the library, not {kind!r}")
        entry = registry.entry(kind, entry_id)
        item = {"id": entry_id, "source": "registry", "name": entry["name"], "addedAt": int(time.time()),
                "favorite": favorite, "registryVersion": entry.get("version")}
        if kind == "game":
            item.update({"platform": entry["platform"], "consoleId": (entry.get("consoles") or [None])[0],
                         "fileName": entry["rom"]["fileName"], "sha256": entry["rom"]["sha256"],
                         "size": entry["rom"].get("size"), "notes": "", "lastPlayedAt": None})
        if kind == "console":
            item["platform"] = entry["platform"]
        return self._replace(SECTIONS[kind], item)

    def add_local_game(self, file_path: str | os.PathLike, *, console_id: str, registry: Registry,
                       title: str | None = None, cover_path: str | os.PathLike | None = None,
                       notes: str = "", favorite: bool = True) -> dict:
        """Add one game file from this computer. Copied into the data folder and hashed; never uploaded."""
        source = Path(file_path).expanduser().resolve(strict=False)
        if not source.is_file():
            raise LibraryError(f"game file not found: {source}")
        console = self.console_entry(console_id, registry)
        stored, digest, size = self._store_copy(source, MAX_GAME_BYTES)
        name = _title(title, source)
        item = {"id": f"local-{digest[:12]}", "source": "local", "name": name, "platform": console["platform"],
                "consoleId": console_id, "storedPath": str(stored), "originalPath": str(source),
                "fileName": stored.name, "sha256": digest, "size": size, "favorite": favorite,
                "notes": notes or "", "lastPlayedAt": None, "addedAt": int(time.time()), "coverPath": None}
        if cover_path:
            item.update(self._cover(cover_path))
        return self._replace("games", item)

    def add_local_folder(self, folder: str | os.PathLike, *, console_id: str, registry: Registry) -> list[dict]:
        """Add every game-looking file in a folder (recursively), all for one console."""
        root = Path(folder).expanduser().resolve(strict=False)
        if not root.is_dir():
            raise LibraryError(f"folder not found: {root}")
        files = sorted(p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in GAME_SUFFIXES)
        if not files:
            raise LibraryError(f"no game files found in {root}")
        return [self.add_local_game(p, console_id=console_id, registry=registry) for p in files]

    def _cover(self, cover_path) -> dict:
        cover = Path(cover_path).expanduser().resolve(strict=False)
        if not cover.is_file() or cover.suffix.lower() not in COVER_SUFFIXES:
            raise LibraryError(f"cover must be an image file ({', '.join(sorted(COVER_SUFFIXES))}): {cover}")
        stored, digest, _ = self._store_copy(cover, MAX_COVER_BYTES)
        return {"coverPath": str(stored), "coverSha256": digest}

    # ------------------------------------------------------------ edits
    def update_game(self, item_id: str, registry: Registry | None = None, **fields) -> dict:
        unknown = set(fields) - EDITABLE_GAME_FIELDS
        if unknown:
            raise LibraryError(f"cannot edit {', '.join(sorted(unknown))}")
        game = self.game(item_id)
        changes = {k: v for k, v in fields.items() if k != "coverPath"}
        if "name" in changes:
            changes["name"] = _title(changes["name"], None)
        if "notes" in changes and len(str(changes["notes"])) > 4000:
            raise LibraryError("notes must be 4000 characters or fewer")
        if "consoleId" in changes:
            if registry is None:
                raise LibraryError("changing the console needs the registry")
            changes["platform"] = self.console_entry(changes["consoleId"], registry)["platform"]
        if "coverPath" in fields:
            changes.update(self._cover(fields["coverPath"]) if fields["coverPath"] else {"coverPath": None, "coverSha256": None})
        return self._replace("games", {**game, **changes})

    # ---------------------------------------------- console/controller configs
    def add_console_config(self, registry: Registry, *, base_id: str, name: str | None = None,
                           settings: dict | None = None) -> dict:
        """Save a console configuration: a registry console plus schema-backed settings."""
        base = registry.entry("console", base_id)
        now = int(time.time())
        item = {"id": f"console-{secrets.token_hex(4)}", "source": "config", "name": _title(name or base["name"], None, "name"),
                "baseId": base_id, "platform": base["platform"], "model": base.get("model", ""),
                "settings": console_settings(settings), "favorite": False, "addedAt": now, "updatedAt": now}
        return self._replace("consoles", item)

    def add_controller_config(self, registry: Registry, *, base_id: str, name: str | None = None,
                              gamepads=None, mapping: dict | None = None) -> dict:
        """Save a controller configuration: a registry controller plus gamepads and a button mapping."""
        base = registry.entry("controller", base_id)
        now = int(time.time())
        item = {"id": f"controller-{secrets.token_hex(4)}", "source": "config", "name": _title(name or base["name"], None, "name"),
                "baseId": base_id, "platforms": sorted(base.get("defaultMapping", {})),
                "gamepads": _gamepads(base.get("gamepads", 1) if gamepads is None else gamepads),
                "mapping": controller_mapping_config(base, mapping), "favorite": False, "addedAt": now, "updatedAt": now}
        return self._replace("controllers", item)

    def update_config(self, kind: str, item_id: str, registry: Registry, **fields) -> dict:
        """Edit a saved console or controller configuration (registry items keep their id only)."""
        if kind not in EDITABLE_CONFIG_FIELDS:
            raise LibraryError(f"only console and controller configurations are edited here, not {kind!r}")
        unknown = set(fields) - EDITABLE_CONFIG_FIELDS[kind]
        if unknown:
            raise LibraryError(f"cannot edit {', '.join(sorted(unknown))}")
        current = self.item(kind, item_id)
        if current.get("source") != "config":
            raise LibraryError(f"{current['name']} comes from the registry; save it as a new configuration to change it")
        changes = {"updatedAt": int(time.time())}
        if "name" in fields:
            changes["name"] = _title(fields["name"], None, "name")
        if "favorite" in fields:
            changes["favorite"] = bool(fields["favorite"])
        base_id = fields.get("baseId", current["baseId"])
        base = registry.entry(kind, base_id)
        if kind == "console":
            changes.update({"baseId": base_id, "platform": base["platform"], "model": base.get("model", "")})
            if "settings" in fields:
                changes["settings"] = console_settings(fields["settings"])
        else:
            changes.update({"baseId": base_id, "platforms": sorted(base.get("defaultMapping", {}))})
            if "gamepads" in fields:
                changes["gamepads"] = _gamepads(fields["gamepads"])
            changes["mapping"] = controller_mapping_config(base, fields.get("mapping", current.get("mapping")))
        return self._replace(SECTIONS[kind], {**current, **changes})

    def item(self, kind: str, item_id: str) -> dict:
        for item in self.load()[_section(kind)]:
            if item["id"] == item_id:
                return item
        raise LibraryError(f"{kind} {item_id!r} is not in your library")

    def _config(self, kind: str, item_id) -> dict | None:
        for item in self.load()[_section(kind)]:
            if item["id"] == item_id and item.get("source") == "config":
                return item
        return None

    def console_entry(self, console_id: str, registry: Registry) -> dict:
        """The registry console behind a registry id or a saved console configuration."""
        config = self._config("console", console_id)
        return registry.entry("console", config["baseId"] if config else console_id)

    def resolve_parts(self, console_id: str, controller_id: str, mapping: dict | None = None) -> dict:
        """Registry ids plus overrides for ``preview.compose``; registry ids pass through unchanged."""
        if not console_id:
            raise LibraryError("choose a console")
        if not controller_id:
            raise LibraryError("choose a controller")
        console = self._config("console", console_id)
        controller = self._config("controller", controller_id)
        merged = {**(controller.get("mapping") or {}), **(mapping or {})} if controller else mapping
        return {"console_id": console["baseId"] if console else console_id,
                "controller_id": controller["baseId"] if controller else controller_id,
                "console_settings": dict(console.get("settings") or {}) if console else None,
                "gamepads": controller.get("gamepads") if controller else None,
                "mapping": merged or None,
                "lenient_mapping": bool(controller)}

    def mark_played(self, item_id: str) -> dict:
        return self._replace("games", {**self.game(item_id), "lastPlayedAt": int(time.time())})

    def remove(self, kind: str, item_id: str) -> None:
        section = _section(kind)
        data = self.load()
        self._save({**data, section: [i for i in data[section] if i["id"] != item_id]})

    def set_favorite(self, kind: str, item_id: str, favorite: bool) -> dict:
        section = _section(kind)
        for item in self.load()[section]:
            if item["id"] == item_id:
                return self._replace(section, {**item, "favorite": bool(favorite)})
        raise LibraryError(f"{kind} {item_id!r} is not in your library")

    def game(self, item_id: str) -> dict:
        for item in self.load()["games"]:
            if item["id"] == item_id:
                return item
        raise LibraryError(f"game {item_id!r} is not in your library")


def console_settings(settings: dict | None) -> dict:
    """Only the console settings the manifest schema accepts, validated."""
    settings = settings or {}
    if not isinstance(settings, dict):
        raise LibraryError("console settings must be an object")
    unknown = set(settings) - set(CONSOLE_SETTINGS)
    if unknown:
        raise LibraryError(f"unknown console settings: {', '.join(sorted(unknown))}")
    out = {}
    if settings.get("cpus") not in (None, ""):
        try:
            cpus = float(settings["cpus"])
        except (TypeError, ValueError) as exc:
            raise LibraryError("CPUs must be a number") from exc
        if not 0 < cpus <= 256:
            raise LibraryError("CPUs must be more than 0 and at most 256")
        out["cpus"] = int(cpus) if cpus.is_integer() else cpus
    if settings.get("memory") not in (None, ""):
        memory = str(settings["memory"]).strip()
        if not MEMORY.match(memory):
            raise LibraryError("memory must look like 256MiB or 1GiB")
        out["memory"] = memory
    if settings.get("port") not in (None, ""):
        try:
            port = int(settings["port"])
        except (TypeError, ValueError) as exc:
            raise LibraryError("port must be a whole number") from exc
        if str(port) != str(settings["port"]).strip() or not 1 <= port <= 65535:
            raise LibraryError("port must be a whole number from 1 to 65535")
        out["port"] = port
    if settings.get("network") not in (None, ""):
        if settings["network"] not in NETWORK_MODES:
            raise LibraryError("network must be none or bridge")
        out["network"] = settings["network"]
    return out


def controller_mapping_config(controller: dict, mapping: dict | None) -> dict:
    """A saved button -> target mapping, checked against the controller's buttons and targets."""
    if mapping is None:
        return {}
    if not isinstance(mapping, dict) or len(mapping) > 64:
        raise LibraryError("mapping must be an object with at most 64 buttons")
    buttons = set(controller.get("buttons") or [])
    targets = set(controller.get("targets") or [])
    out = {}
    for button, target in mapping.items():
        if target in (None, ""):
            continue
        if buttons and button not in buttons:
            raise LibraryError(f"{button!r} is not a button on {controller['name']}")
        target = str(target)
        if not MAPPING_TARGET.match(target) or (targets and target not in targets):
            raise LibraryError(f"{target!r} is not a target {controller['name']} can map {button!r} to")
        out[str(button)] = target
    return out


def _gamepads(value) -> int:
    try:
        count = int(value)
    except (TypeError, ValueError) as exc:
        raise LibraryError("gamepads must be a whole number from 0 to 8") from exc
    if not 0 <= count <= 8:
        raise LibraryError("gamepads must be a whole number from 0 to 8")
    return count


def _section(kind: str) -> str:
    if kind not in SECTIONS:
        raise LibraryError(f"unknown library kind {kind!r}")
    return SECTIONS[kind]


def _title(title, source: Path | None, label: str = "game title") -> str:
    value = str(title or (source.stem if source else "")).strip()
    if not value or len(value) > 120:
        raise LibraryError(f"{label} must be 1-120 characters")
    return value


def game_source(item: dict, registry: Registry) -> Path | bytes:
    """A verified local Path (own files) or bytes (registry games) for a game's ROM."""
    if item.get("source") == "local":
        path = Path(item["storedPath"])
        if not path.is_file():
            raise LibraryError(f"{item['name']}: the stored copy {path} is missing")
        if file_sha256(path) != item["sha256"]:
            raise LibraryError(f"{item['name']}: the stored copy changed (SHA-256 differs)")
        return path
    entry = registry.entry("game", item["id"])
    rom = entry["rom"]
    if rom.get("bundled") and rom.get("path"):
        return registry.file({"path": rom["path"], "sha256": rom["sha256"], "size": rom.get("size")})
    if not rom.get("url"):
        raise RegistryError(f"{entry['name']} has no download source")
    return registry.download(rom["url"], rom["sha256"], rom.get("size"))
