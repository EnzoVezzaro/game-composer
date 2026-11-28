"""The user's local library: "My consoles", "My games" and controllers.

Stored in the user data folder as ``library.json`` plus a content-addressed
``library/files/`` store.  Registry items are stored by id.  The user can add
any game file or folder from their own disk: it is copied into the data
folder, hashed with SHA-256 for integrity, and never uploaded anywhere.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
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
        console = registry.entry("console", console_id)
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
            changes["platform"] = registry.entry("console", changes["consoleId"])["platform"]
        if "coverPath" in fields:
            changes.update(self._cover(fields["coverPath"]) if fields["coverPath"] else {"coverPath": None, "coverSha256": None})
        return self._replace("games", {**game, **changes})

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


def _section(kind: str) -> str:
    if kind not in SECTIONS:
        raise LibraryError(f"unknown library kind {kind!r}")
    return SECTIONS[kind]


def _title(title, source: Path | None) -> str:
    value = (title or (source.stem if source else "")).strip()
    if not value or len(value) > 120:
        raise LibraryError("game title must be 1-120 characters")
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
