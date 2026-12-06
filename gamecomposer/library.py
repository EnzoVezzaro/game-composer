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

import base64
import hashlib
import json
import os
import re
import secrets
import shutil
import tempfile
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable
from urllib.parse import unquote, urlparse

from .catalog_db import CatalogDB
from .registry import Registry, RegistryError, data_dir

SECTIONS = {"console": "consoles", "game": "games", "controller": "controllers"}
EDITABLE_GAME_FIELDS = {"name", "consoleId", "favorite", "lastPlayedAt", "notes", "coverPath"}
# File types picked up when a whole folder is imported.
GAME_SUFFIXES = {".nes", ".fds", ".sfc", ".smc", ".gb", ".gbc", ".gba", ".md", ".gen", ".sms", ".gg",
                 ".n64", ".z64", ".v64", ".nds", ".iso", ".cue", ".chd", ".pce", ".a26",
                 ".ngp", ".ngc", ".ws", ".wsc", ".vb", ".smd", ".bin", ".lnx", ".a52",
                 ".zip", ".7z"}
COVER_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
MEMORY = re.compile(r"^[1-9][0-9]*(Ki|Mi|Gi|Ti|K|M|G|T)?B?$")
MAPPING_TARGET = re.compile(r"^[a-zA-Z0-9._-]{1,32}$")
NETWORK_MODES = ("none", "bridge")
CONSOLE_SETTINGS = ("cpus", "memory", "port", "network")
EDITABLE_CONFIG_FIELDS = {"console": {"name", "baseId", "settings", "favorite"},
                          "controller": {"name", "baseId", "gamepads", "mapping", "favorite"}}
MAX_GAME_BYTES = 16 * 1024 ** 3
MAX_EMULATOR_BYTES = 128 * 1024 ** 2
MAX_COVER_BYTES = 20 * 1024 ** 2
CHUNK = 1024 * 1024
Fetcher = Callable[[str], bytes]


class LibraryError(ValueError):
    pass


def fetch_url(url: str, *, max_bytes: int = MAX_EMULATOR_BYTES) -> bytes:
    """Fetch one HTTPS URL into memory, bounded and without credentials."""
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise LibraryError("source URL must use HTTPS without embedded credentials")
    request = urllib.request.Request(url, headers={"User-Agent": "GameComposer/0.2"})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            if urlparse(getattr(response, "geturl", lambda: url)()).scheme != "https":
                raise LibraryError("source URL redirect must stay on HTTPS")
            data = response.read(max_bytes + 1)
    except (urllib.error.URLError, OSError, TimeoutError) as exc:
        raise LibraryError(f"cannot fetch {url}: {exc}") from exc
    if len(data) > max_bytes:
        raise LibraryError(f"{url} is larger than {max_bytes} bytes")
    return data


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
    fetcher: Fetcher | None = None
    _catalog: CatalogDB | None = field(default=None, init=False, repr=False)

    @property
    def path(self) -> Path:
        return Path(self.root) / "library.json"

    @property
    def store(self) -> Path:
        return Path(self.root) / "library" / "files"

    @property
    def catalog(self) -> CatalogDB:
        """The SQLite source of truth; the JSON file is kept as a mirror."""
        if self._catalog is None:
            self._catalog = CatalogDB(self.root)
            self._catalog.connect().close()
        return self._catalog

    # ---------------------------------------------------------- storage
    def load(self) -> dict:
        data = self.catalog.snapshot()
        # Read-through: a JSON entry that was never migrated is still the
        # user's data. Add it to the database view without dropping DB rows.
        if self.path.is_file():
            try:
                mirror = json.loads(self.path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                raise LibraryError(f"library file is unreadable: {self.path}: {exc}") from exc
            if not isinstance(mirror, dict) or mirror.get("schemaVersion") != 1:
                raise LibraryError(f"library file has an unknown format: {self.path}")
            for kind, section in SECTIONS.items():
                known = {item["id"] for item in data[section]}
                for item in mirror.get(section, []) or []:
                    if isinstance(item, dict) and item.get("id") and item["id"] not in known:
                        data[section].append(item)
                        known.add(item["id"])
                        self.catalog.sync_snapshot(data)
        return data

    def _save(self, data: dict) -> dict:
        self.catalog.sync_snapshot(data)  # authoritative write happens first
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
        item = {"id": entry_id, "source": "registry", "provenance": "registry", "name": entry["name"],
                "addedAt": int(time.time()), "favorite": favorite, "registryVersion": entry.get("version"),
                "license": entry.get("license")}
        if kind == "game":
            registry.source_bytes(entry)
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
        from .rom_archive import game_file
        with game_file(source, console["platform"]) as rom:
            name = _title(title, rom)
            stored, digest, size = self._store_copy(rom, MAX_GAME_BYTES)
            provenance = "zip" if rom != source else "file"
        existing = self.catalog.find_by_sha256("game", digest)
        if existing:
            return existing
        item = {"id": f"local-{digest[:12]}", "source": "local", "provenance": provenance, "name": name,
                "platform": console["platform"], "consoleId": console_id, "storedPath": str(stored),
                "originalPath": str(source), "fileName": stored.name, "sha256": digest, "size": size,
                "favorite": favorite, "notes": notes or "", "lastPlayedAt": None,
                "addedAt": int(time.time()), "coverPath": None}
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

    def add_uploaded_file(self, file_path: str | os.PathLike, *, kind: str = "game", name: str | None = None,
                          console_id: str | None = None, registry: Registry | None = None,
                          title: str | None = None, notes: str = "") -> dict:
        """Persist a file the user uploaded, recording that it came from an upload."""
        source = Path(file_path).expanduser().resolve(strict=False)
        if not source.is_file():
            raise LibraryError(f"uploaded file not found: {source}")
        platform = self.console_entry(console_id, registry)["platform"] if console_id and registry is not None else None
        if kind == "game":
            from .rom_archive import ROM_PLATFORMS, game_file
            with game_file(source, platform) as rom:
                stored, digest, size = self._store_copy(rom, MAX_GAME_BYTES)
                provenance = "zip" if rom != source else "upload"
                if provenance == "zip":
                    platform = platform or ROM_PLATFORMS[rom.suffix]
        else:
            stored, digest, size = self._store_copy(source, MAX_GAME_BYTES)
            provenance = "upload"
        existing = self.catalog.find_by_sha256(kind, digest)
        if existing:
            return existing
        item = {"id": f"upload-{digest[:12]}", "source": "upload", "provenance": provenance,
                "name": _title(name or title or (stored.stem if provenance == "zip" else source.name), None), "platform": platform,
                "consoleId": console_id, "storedPath": str(stored), "originalPath": str(source),
                "fileName": stored.name, "sha256": digest, "size": size, "favorite": True,
                "notes": notes, "lastPlayedAt": None, "addedAt": int(time.time()), "coverPath": None}
        return self._replace(SECTIONS[kind], item)

    def inspect_url(self, url: str, *, kind: str | None = None, max_bytes: int = MAX_EMULATOR_BYTES,
                    fetcher: Fetcher | None = None) -> dict:
        """Fetch and hash an HTTPS asset without adding it to the catalog."""
        parsed = urlparse(url)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            raise LibraryError("source URL must use HTTPS without embedded credentials")
        from .rom_archive import MAX_ZIP_BYTES, ROM_PLATFORMS, game_file, is_zip_game
        data = (fetcher or self.fetcher or fetch_url)(url)
        if not data or len(data) > max_bytes:
            raise LibraryError(f"{url}: asset must be between 1 byte and {max_bytes} bytes")
        filename = Path(unquote(parsed.path)).name or "asset"
        metadata = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "size": len(data), "fileName": filename}
        if kind == "game" and is_zip_game(filename, data[:4]):
            if len(data) > MAX_ZIP_BYTES:
                raise LibraryError("ZIP exceeds the compressed size limit.")
            with tempfile.TemporaryDirectory(prefix=".url-") as staging:
                archive = Path(staging) / "game.zip"
                archive.write_bytes(data)
                with game_file(archive) as rom:
                    metadata["rom"] = {"fileName": rom.name, "sha256": file_sha256(rom),
                                       "platform": ROM_PLATFORMS[rom.suffix]}
        return metadata

    def add_from_url(self, url: str, *, kind: str = "game", name: str | None = None, title: str | None = None,
                     console_id: str | None = None, platform: str | None = None, registry: Registry | None = None,
                     sha256: str | None = None, size: int | None = None, license: str | None = None,
                     max_bytes: int | None = None, fetcher: Fetcher | None = None,
                     notes: str = "", favorite: bool = True) -> dict:
        """Fetch, verify, store and catalogue an HTTPS asset, pinned by SHA-256.

        A second URL with the same digest for the same kind returns the
        existing entry instead of writing a duplicate. Nothing is uploaded:
        the bytes are copied into the local content-addressed store.
        """
        _section(kind)  # validate; keep the singular kind for catalog lookups
        parsed = urlparse(url)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            raise LibraryError("source URL must use HTTPS without embedded credentials")
        from .rom_archive import MAX_ZIP_BYTES, ROM_PLATFORMS, game_file, is_zip_game
        limit = max_bytes or (MAX_GAME_BYTES if kind == "game" else MAX_EMULATOR_BYTES)
        filename = Path(unquote(parsed.path)).name or ("game.bin" if kind == "game" else "emulator.bin")
        expects_zip = kind == "game" and is_zip_game(filename, b"")
        if expects_zip and not sha256:
            raise LibraryError("A game ZIP URL requires its SHA-256 pin.")
        fetch = fetcher or self.fetcher or fetch_url
        data = fetch(url)
        if not isinstance(data, (bytes, bytearray)):
            raise LibraryError("URL fetcher must return bytes")
        data = bytes(data)
        if not data or len(data) > limit:
            raise LibraryError(f"{url}: asset must be between 1 byte and {limit} bytes")
        digest = hashlib.sha256(data).hexdigest()
        if sha256 and digest != sha256.lower():
            raise LibraryError(f"SHA-256 mismatch for {url}: expected {sha256.lower()}, got {digest}")
        if size is not None and len(data) != size:
            raise LibraryError(f"size mismatch for {url}: expected {size}, got {len(data)}")
        zipped = kind == "game" and is_zip_game(filename, data[:4])
        archive = {}
        if zipped:
            if not sha256:
                raise LibraryError("A game ZIP URL requires its SHA-256 pin.")
            if len(data) > MAX_ZIP_BYTES:
                raise LibraryError("ZIP exceeds the compressed size limit.")
            archive = {"archiveSha256": digest, "archiveSize": len(data)}
        else:
            existing = self.catalog.find_by_sha256(kind, digest)
            if existing:
                return existing
        if console_id and registry is not None:
            platform = self.console_entry(console_id, registry)["platform"]
        # The store holds the extracted ROM's name and digest, never those of the ZIP.
        with tempfile.TemporaryDirectory(prefix=".url-") as staging:
            temporary = Path(staging) / ("game.zip" if zipped else safe_file_name(filename))
            temporary.write_bytes(data)
            if zipped:
                with game_file(temporary, platform) as rom:
                    stored, digest, stored_size = self._store_copy(rom, MAX_GAME_BYTES)
                    filename = rom.name
                    platform = platform or ROM_PLATFORMS[rom.suffix]
                existing = self.catalog.find_by_sha256(kind, digest)
                if existing:
                    return existing
            else:
                stored, digest, stored_size = self._store_copy(temporary, limit)
                filename = stored.name
        item_id = f"url-{digest[:12]}"
        item = {"id": item_id, "source": "url", "provenance": "zip" if zipped else "url", "url": url, **archive,
                "name": _title(name or title or filename, None), "platform": platform,
                "consoleId": console_id, "storedPath": str(stored), "fileName": stored.name,
                "sha256": digest, "size": stored_size, "license": license,
                "favorite": favorite, "notes": notes, "lastPlayedAt": None,
                "addedAt": int(time.time()), "coverPath": None}
        if kind == "console":
            item["role"] = "emulator"
        return self._replace(SECTIONS[kind], item)

    def _cover(self, cover_path) -> dict:
        cover = Path(cover_path).expanduser().resolve(strict=False)
        if not cover.is_file() or cover.suffix.lower() not in COVER_SUFFIXES:
            raise LibraryError(f"cover must be an image file ({', '.join(sorted(COVER_SUFFIXES))}): {cover}")
        stored, digest, _ = self._store_copy(cover, MAX_COVER_BYTES)
        return {"coverPath": str(stored), "coverSha256": digest}

    def cover_data(self, item_id: str) -> dict:
        """The stored cover of a game as a data URI, for the desktop cards.

        Read-only. Only a file the library itself stored is read: it must sit
        under ``self.store``, keep an allowed image suffix and size, and still
        match the SHA-256 recorded when it was added. Anything else -> None.
        """
        item = self.item("game", item_id)
        path, digest = item.get("coverPath"), item.get("coverSha256")
        if not path or not digest:
            return {"id": item_id, "dataUri": None}
        cover = Path(path).resolve(strict=False)
        store = self.store.resolve(strict=False)
        if store not in cover.parents or cover.suffix.lower() not in COVER_SUFFIXES or not cover.is_file():
            return {"id": item_id, "dataUri": None}
        data = cover.read_bytes()
        if not data or len(data) > MAX_COVER_BYTES or hashlib.sha256(data).hexdigest() != digest:
            return {"id": item_id, "dataUri": None}
        mime = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
                ".gif": "image/gif", ".svg": "image/svg+xml"}[cover.suffix.lower()]
        return {"id": item_id, "dataUri": f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"}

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
        item = {"id": f"console-{secrets.token_hex(4)}", "source": "config", "provenance": "config",
                "name": _title(name or base["name"], None, "name"),
                "baseId": base_id, "platform": base["platform"], "model": base.get("model", ""),
                "settings": console_settings(settings), "favorite": False, "addedAt": now, "updatedAt": now}
        return self._replace("consoles", item)

    def add_controller_config(self, registry: Registry, *, base_id: str, name: str | None = None,
                              gamepads=None, mapping: dict | None = None) -> dict:
        """Save a controller configuration: a registry controller plus gamepads and a button mapping."""
        base = registry.entry("controller", base_id)
        now = int(time.time())
        item = {"id": f"controller-{secrets.token_hex(4)}", "source": "config", "provenance": "config",
                "name": _title(name or base["name"], None, "name"),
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

    def _source_item(self, kind: str, item_id) -> dict | None:
        from .library_sources import is_source_item
        for item in self.load()[_section(kind)]:
            if item["id"] == item_id and is_source_item(item):
                return item
        return None

    def console_entry(self, console_id: str, registry: Registry) -> dict:
        """The registry console behind a registry id, a saved configuration or a URL/path console."""
        config = self._config("console", console_id) or self._source_item("console", console_id)
        return registry.entry("console", config["baseId"] if config else console_id)

    def resolve_parts(self, console_id: str, controller_id: str, mapping: dict | None = None) -> dict:
        """Registry ids plus overrides for ``preview.compose``; registry ids pass through unchanged.

        A console added from a URL or path resolves to its base registry
        console plus ``emulator_item`` (a core file) or ``build_item`` (a build
        context folder). A controller profile resolves to ``controller_entry``
        (registry-shaped) plus ``profile_item`` so the profile file travels
        with the project.
        """
        from .library_sources import controller_entry
        if not console_id:
            raise LibraryError("choose a console")
        if not controller_id:
            raise LibraryError("choose a controller")
        console = self._config("console", console_id)
        source_console = None if console else self._source_item("console", console_id)
        controller = self._config("controller", controller_id)
        profile = None if controller else self._source_item("controller", controller_id)
        merged = {**(controller.get("mapping") or {}), **(mapping or {})} if controller else mapping
        parts = {"console_id": (console or source_console or {}).get("baseId") or console_id,
                 "controller_id": controller["baseId"] if controller else controller_id,
                 "console_settings": dict(console.get("settings") or {}) if console else None,
                 "gamepads": controller.get("gamepads") if controller else None,
                 "mapping": merged or None,
                 "lenient_mapping": bool(controller or profile)}
        if source_console and source_console.get("role") == "build":
            parts["build_item"] = source_console
        elif source_console:
            parts["emulator_item"] = source_console
        if profile:
            parts.update(controller_entry=controller_entry(profile), profile_item=profile)
        return parts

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
    if item.get("source") in ("local", "url", "upload"):
        path = Path(item["storedPath"])
        if not path.is_file():
            raise LibraryError(f"{item['name']}: the stored copy {path} is missing")
        if file_sha256(path) != item["sha256"]:
            raise LibraryError(f"{item['name']}: the stored copy changed (SHA-256 differs)")
        from .rom_archive import is_zip_game
        with path.open("rb") as handle:
            if is_zip_game(path.name, handle.read(4)):
                raise LibraryError(f"{item['name']}: import this ZIP again so Kitty can validate and store its ROM before play.")
        return path
    return registry.source_bytes(registry.entry("game", item["id"]))
