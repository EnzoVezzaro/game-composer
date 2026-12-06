"""Remote registry client: templates, consoles, games and controllers.

The registry is a public Git repository with one ``index.json``.  The client
reads it from a pinned commit, checks every download against its SHA-256,
keeps a local cache, and falls back to that cache when the network is down.
Nothing here builds, creates or starts a sandbox.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from typing import Callable
from urllib.parse import urlparse

from . import local_catalog

REGISTRY_REPO = "EnzoVezzaro/game-composer-registry"
REGISTRY_COMMIT = "a5009d4db71614ae0480a2811696fd8fcfc3dce2"  # tag 2026.12.05
REGISTRY_INDEX_SHA256 = "75b96c19290a248a5a3ddd37e39af83966e867cc6a78424fb1ccd24f8e52f6eb"
DEFAULT_INDEX_URL = f"https://raw.githubusercontent.com/{REGISTRY_REPO}/{REGISTRY_COMMIT}/index.json"

KINDS = ("template", "console", "game", "controller")
ENTRY_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")
SHA256 = re.compile(r"^[0-9a-f]{64}$")
MAX_INDEX_BYTES = 4 * 1024 * 1024
MAX_FILE_BYTES = 32 * 1024 * 1024
MAX_EMULATOR_SOURCE_BYTES = 128 * 1024 * 1024
OFFLINE_MESSAGE = "Offline, showing cached catalog"

Fetcher = Callable[[str], bytes]


class RegistryError(ValueError):
    """The registry index or a file from it is invalid."""


class RegistryUnavailable(RegistryError):
    """The registry cannot be reached and nothing is cached."""


class IntegrityError(RegistryError):
    """A download does not match its pinned SHA-256."""


def _platform_dir(env: str, mac: str, win_env: str, xdg_env: str, xdg_default: str) -> Path:
    if os.environ.get(env):
        return Path(os.environ[env]).expanduser()
    home = Path.home()
    if sys.platform == "darwin":
        return home / mac
    if os.name == "nt":
        return Path(os.environ.get(win_env) or home) / "Game Composer"
    return Path(os.environ.get(xdg_env) or home / xdg_default) / "game-composer"


def data_dir() -> Path:
    """User data folder holding the library and created sandboxes."""
    return _platform_dir("GAMECOMPOSER_DATA_DIR", "Library/Application Support/Game Composer",
                         "APPDATA", "XDG_DATA_HOME", ".local/share")


def cache_dir() -> Path:
    return _platform_dir("GAMECOMPOSER_CACHE_DIR", "Library/Caches/Game Composer",
                         "LOCALAPPDATA", "XDG_CACHE_HOME", ".cache")


def http_fetch(url: str, *, timeout: float = 15.0, max_bytes: int = MAX_FILE_BYTES) -> bytes:
    """Download an https:// (or local file://) URL with a size cap and no credentials."""
    parsed = urlparse(url)
    if parsed.scheme not in {"https", "file"} or parsed.username or parsed.password:
        raise RegistryError(f"registry URLs must be https:// or file:// without credentials: {url}")
    request = urllib.request.Request(url, headers={"User-Agent": "game-composer"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 - scheme checked above
            data = response.read(max_bytes + 1)
    except (urllib.error.URLError, OSError, TimeoutError) as exc:
        raise RegistryUnavailable(f"cannot reach {url}: {exc}") from exc
    if len(data) > max_bytes:
        raise RegistryError(f"{url} is larger than {max_bytes} bytes")
    return data


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def safe_relative(path: str, label: str) -> str:
    parts = PurePosixPath(path).parts
    if not path or path.startswith("/") or "\\" in path or any(p in {"", ".", ".."} for p in parts):
        raise RegistryError(f"{label} has an unsafe path: {path!r}")
    return PurePosixPath(*parts).as_posix()


def _check_file(item, label: str) -> None:
    if not isinstance(item, dict):
        raise RegistryError(f"{label} must be an object")
    safe_relative(str(item.get("path", "")), label)
    if not SHA256.match(str(item.get("sha256", ""))):
        raise RegistryError(f"{label}.sha256 must be 64 hex characters")
    if not isinstance(item.get("size"), int) or item["size"] < 0:
        raise RegistryError(f"{label}.size must be a non-negative integer")


def _pinned_asset(source, label: str) -> None:
    if not isinstance(source, dict):
        raise RegistryError(f"{label} needs a url or a path")
    if not isinstance(source.get("sha256"), str) or not SHA256.fullmatch(source["sha256"]):
        raise RegistryError(f"{label} must have a 64-hex sha256")
    if "size" in source and (type(source["size"]) is not int or source["size"] < 1):
        raise RegistryError(f"{label}.size must be a positive integer")


def _asset_url(url, label: str) -> None:
    message = f"{label} must be https with a host and no credentials"
    if not isinstance(url, str) or not url or any(ord(c) <= 32 or c == "\\" for c in url):
        raise RegistryError(message)
    try:
        parsed = urlparse(url)
        if (parsed.scheme == "https" and parsed.hostname and parsed.username is None
                and parsed.password is None and parsed.port != 0):
            return
    except ValueError:
        pass
    raise RegistryError(message)


def _asset_path(path, label: str) -> str:
    if (not isinstance(path, str) or not path or not PurePosixPath(path).parts
            or any(ord(char) < 32 or char in ":?#%" for char in path)):
        raise RegistryError(f"{label} has an unsafe path: {path!r}")
    return safe_relative(path, label)


def _declared_asset(entry: dict, path: str, source: dict, label: str) -> dict:
    matches = [item for item in entry.get("files", []) if item["path"] == path]
    if (len(matches) != 1 or matches[0]["sha256"] != source["sha256"] or matches[0]["size"] < 1
            or ("size" in source and matches[0]["size"] != source["size"])):
        raise RegistryError(f"{label} must match one non-empty bundled file's path, SHA-256 and size")
    # Published descriptors must never choose a path on the host.
    return {key: matches[0][key] for key in ("path", "sha256", "size")}


def _game_asset(entry: dict, label: str) -> tuple[str, dict]:
    rom = entry.get("rom")
    _pinned_asset(rom, label)
    if "size" not in rom:
        raise RegistryError(f"{label}.size must be a positive integer")
    if "bundled" in rom and type(rom["bundled"]) is not bool:
        raise RegistryError(f"{label}.bundled must be a boolean")
    if rom.get("bundled") is True and "path" not in rom:
        raise RegistryError(f"{label}.path is required for a bundled ROM")
    if "url" in rom:
        _asset_url(rom["url"], f"{label}.url")
    if "path" in rom:
        path = _asset_path(rom["path"], label)
        if rom.get("bundled") is True:
            return "file", _declared_asset(entry, path, rom, label)
    if "url" in rom:
        return "url", rom
    raise RegistryError(f"{label} needs a url or a path to a declared bundled file")


def _console_asset(entry: dict, label: str) -> tuple[str, dict]:
    manifest = entry.get("manifest")
    emulator = manifest.get("emulator") if isinstance(manifest, dict) else None
    source = emulator.get("source") if isinstance(emulator, dict) else None
    _pinned_asset(source, label)
    if ("url" in source) == ("path" in source):
        raise RegistryError(f"{label} needs exactly one url or path")
    if "url" in source:
        _asset_url(source["url"], f"{label}.url")
        if "maxBytes" in source and (type(source["maxBytes"]) is not int or source["maxBytes"] < 1):
            raise RegistryError(f"{label}.maxBytes must be a positive integer")
        return "url", source
    path = _asset_path(source["path"], label)
    if not source["path"].startswith("./image/") or not path.startswith("image/"):
        raise RegistryError(f"{label}.path must be under ./image")
    build_context = _asset_path(entry.get("buildContext"), f"{label} build context")
    if build_context != entry["buildContext"].rstrip("/"):
        raise RegistryError(f"{label} build context must be a canonical registry path")
    return "file", _declared_asset(entry, f"{build_context}/{path.removeprefix('image/')}", source, label)


def _check_kind_fields(entry: dict, label: str) -> None:
    """Check descriptive fields and require a real source for games and consoles."""
    kind = entry["kind"]
    if ("platform" in entry or kind in {"game", "console"}) and (
            not isinstance(entry.get("platform"), str) or not entry["platform"].strip()):
        raise RegistryError(f"{label}.platform must be a non-empty string")
    if "consoles" in entry and (not isinstance(entry["consoles"], list)
                                or not all(isinstance(c, str) and c for c in entry["consoles"])):
        raise RegistryError(f"{label}.consoles must be a list of ids")
    if kind == "console":
        if "core" in entry and (not isinstance(entry["core"], str) or not entry["core"]):
            raise RegistryError(f"{label}.core must be a non-empty string")
        _console_asset(entry, f"{label}.manifest.emulator.source")
    if kind == "game":
        _game_asset(entry, f"{label}.rom")
        file_name = entry["rom"].get("fileName")
        if _asset_path(file_name, f"{label}.rom.fileName") != file_name or "/" in file_name:
            raise RegistryError(f"{label}.rom.fileName must be a file name, not a path")
    if kind == "controller" and "defaultMapping" in entry:
        mapping = entry["defaultMapping"]
        if not isinstance(mapping, dict) or not all(isinstance(v, dict) for v in mapping.values()):
            raise RegistryError(f"{label}.defaultMapping must map platform -> button mapping")
    for key in ("icon", "cover", "layout"):
        if key in entry:
            _check_file(entry[key], f"{label}.{key}")


def entry_platforms(entry: dict) -> list[str]:
    """Platforms an entry belongs to, sorted.

    Consoles and games name one ``platform``; templates list platforms in
    ``consoles``; controllers cover every platform in ``defaultMapping``.
    """
    found: set[str] = set()
    if isinstance(entry.get("platform"), str) and entry["platform"]:
        found.add(entry["platform"])
    if entry.get("kind") == "template":
        found.update(c for c in entry.get("consoles", []) if isinstance(c, str))
    if isinstance(entry.get("defaultMapping"), dict):
        found.update(entry["defaultMapping"])
    return sorted(found)


def validate_index(index) -> dict:
    """Structural checks on index.json; returns it unchanged."""
    if not isinstance(index, dict) or index.get("schemaVersion") != 1:
        raise RegistryError("registry index must be an object with schemaVersion 1")
    entries = index.get("entries")
    if not isinstance(entries, list):
        raise RegistryError("registry index must contain an entries list")
    seen = set()
    for n, entry in enumerate(entries):
        label = f"entries[{n}]"
        if not isinstance(entry, dict) or entry.get("kind") not in KINDS:
            raise RegistryError(f"{label}.kind must be one of {', '.join(KINDS)}")
        if not ENTRY_ID.match(str(entry.get("id", ""))):
            raise RegistryError(f"{label}.id is not a valid registry id")
        key = (entry["kind"], entry["id"])
        if key in seen:
            raise RegistryError(f"duplicate registry entry {entry['kind']}/{entry['id']}")
        seen.add(key)
        if not isinstance(entry.get("name"), str) or not entry["name"]:
            raise RegistryError(f"{label}.name is required")
        files = entry.get("files", [])
        if not isinstance(files, list):
            raise RegistryError(f"{label}.files must be a list")
        for m, item in enumerate(files):
            _check_file(item, f"{label}.files[{m}]")
        if entry["kind"] == "template":
            _check_file(entry.get("manifest"), f"{label}.manifest")
        _check_kind_fields(entry, label)
    return index


@dataclass
class Registry:
    """Client for one registry index URL."""

    index_url: str = field(default_factory=lambda: os.environ.get("GAMECOMPOSER_REGISTRY_URL") or DEFAULT_INDEX_URL)
    cache: Path = field(default_factory=cache_dir)
    fetch: Fetcher = http_fetch
    index_sha256: str | None = None
    _catalog: dict | None = field(default=None, init=False, repr=False)

    def __post_init__(self) -> None:
        if self.index_sha256 is None and self.index_url == DEFAULT_INDEX_URL:
            self.index_sha256 = REGISTRY_INDEX_SHA256
        self.cache = Path(self.cache)

    @property
    def base_url(self) -> str:
        return self.index_url.rsplit("/", 1)[0] + "/"

    @property
    def _index_cache(self) -> Path:
        return self.cache / "registry" / _sha(self.index_url.encode())[:16]

    def _write_cache(self, data: bytes) -> None:
        directory = self._index_cache
        directory.mkdir(parents=True, exist_ok=True)
        _atomic_write(directory / "index.json", data)
        meta = {"url": self.index_url, "fetchedAt": int(time.time()), "sha256": _sha(data)}
        _atomic_write(directory / "meta.json", json.dumps(meta).encode())

    def catalog(self, *, refresh: bool = False) -> dict:
        """Return the index plus its state: online, or offline from cache."""
        if self._catalog is not None and not refresh:
            return self._catalog
        try:
            data = self.fetch(self.index_url)
            if self.index_sha256 and _sha(data) != self.index_sha256:
                raise IntegrityError(f"registry index SHA-256 mismatch for {self.index_url}")
            index = validate_index(_json(data, "registry index"))
            self._write_cache(data)
            state, message, fetched = "online", "", int(time.time())
        except IntegrityError:
            raise
        except RegistryUnavailable as exc:
            cached = self._index_cache / "index.json"
            if not cached.is_file():
                raise RegistryUnavailable(f"Registry is unreachable and nothing is cached yet. {exc}") from exc
            index = validate_index(_json(cached.read_bytes(), "cached registry index"))
            fetched = _json((self._index_cache / "meta.json").read_bytes(), "cache metadata").get("fetchedAt")
            state, message = "offline", OFFLINE_MESSAGE
        if self.index_url == DEFAULT_INDEX_URL:
            index = local_catalog.merge(index)
        self._catalog = {"state": state, "message": message, "url": self.index_url,
                         "fetchedAt": fetched, "version": index.get("version"), "index": index}
        return self._catalog

    def entries(self, kind: str | None = None, query: str = "", platform: str | None = None) -> list[dict]:
        if kind is not None and kind not in KINDS:
            raise RegistryError(f"unknown registry kind {kind!r}")
        needle = query.strip().lower()
        result = []
        for entry in self.catalog()["index"]["entries"]:
            if kind and entry["kind"] != kind:
                continue
            # A game's ``consoles`` holds console ids, so a console id also matches.
            platforms = set(entry_platforms(entry)) | set(entry.get("consoles", []))
            if platform and platform.lower() not in platforms:
                continue
            haystack = " ".join([entry["id"], entry["name"], entry.get("description", ""),
                                 entry.get("publisher", ""), entry.get("model", ""),
                                 str(entry.get("core", "")), *entry_platforms(entry),
                                 *entry.get("tags", [])]).lower()
            if needle and needle not in haystack:
                continue
            result.append(entry)
        return result

    def platforms(self) -> list[dict]:
        """One row per platform with the entry ids of each kind that cover it."""
        rows: dict[str, dict] = {}
        for entry in self.catalog()["index"]["entries"]:
            for name in entry_platforms(entry):
                row = rows.setdefault(name, {"platform": name, **{f"{k}s": [] for k in KINDS}})
                row[f"{entry['kind']}s"].append(entry["id"])
        return [rows[name] for name in sorted(rows)]

    def find(self, entry_id: str, kind: str | None = None) -> dict:
        """Look an id up across kinds; ambiguous ids need ``kind``."""
        matches = [e for e in self.entries(kind) if e["id"] == entry_id]
        if not matches:
            raise RegistryError(f"{entry_id!r} is not in the registry")
        if len(matches) > 1:
            kinds = ", ".join(sorted(e["kind"] for e in matches))
            raise RegistryError(f"{entry_id!r} exists as {kinds}; pass a kind")
        return matches[0]

    def entry(self, kind: str, entry_id: str) -> dict:
        for entry in self.entries(kind):
            if entry["id"] == entry_id:
                return entry
        raise RegistryError(f"{kind} {entry_id!r} is not in the registry")

    def _blob(self, sha256: str) -> Path:
        return self.cache / "blobs" / sha256[:2] / sha256

    def _verified(self, url: str, sha256: str, size: int | None, label: str,
                  max_bytes: int = MAX_FILE_BYTES) -> bytes:
        if not SHA256.match(sha256 or ""):
            raise RegistryError(f"{label} has no valid sha256")
        blob = self._blob(sha256)
        if blob.is_file():
            data = blob.read_bytes()
            if _sha(data) == sha256 and (size is None or len(data) == size) and len(data) <= max_bytes:
                return data
        data = http_fetch(url, max_bytes=max_bytes) if self.fetch is http_fetch else self.fetch(url)
        if len(data) > max_bytes:
            raise RegistryError(f"{label} is larger than {max_bytes} bytes")
        if _sha(data) != sha256 or (size is not None and len(data) != size):
            raise IntegrityError(f"{label} does not match its pinned SHA-256 ({url})")
        blob.parent.mkdir(parents=True, exist_ok=True)
        _atomic_write(blob, data)
        return data

    def file(self, item: dict) -> bytes:
        """Download one registry file ({path, sha256, size}) and verify it.

        Built-in local entries carry ``localPath``; their bytes come from this
        installation and are checked against the same pinned digest.
        """
        path = safe_relative(item["path"], "registry file")
        if item.get("localPath"):
            data = Path(item["localPath"]).read_bytes()
            if _sha(data) != item["sha256"] or (item.get("size") is not None and len(data) != item["size"]):
                raise IntegrityError(f"local catalog file does not match its pinned SHA-256 ({path})")
            return data
        return self._verified(self.base_url + path, item["sha256"], item.get("size"), path)

    def download(self, url: str, sha256: str, size: int | None = None, *, max_bytes: int = MAX_FILE_BYTES) -> bytes:
        """Download an upstream asset that is pinned by URL and SHA-256."""
        if urlparse(url).scheme != "https" and not url.startswith("file:"):
            raise RegistryError(f"upstream asset URL must be https: {url}")
        return self._verified(url, sha256, size, url, max_bytes)

    def source_bytes(self, entry: dict) -> bytes:
        """Fetch and verify the exact ROM or emulator asset without executing it."""
        is_game = entry["kind"] == "game"
        if not is_game and entry["kind"] != "console":
            raise RegistryError("only games and consoles have runnable registry sources")
        transport, source = (_game_asset(entry, f"{entry['name']} ROM") if is_game
                             else _console_asset(entry, f"{entry['name']} emulator"))
        if transport == "file":
            data = self.file(source)
        elif is_game:
            data = self.download(source["url"], source["sha256"], source.get("size"))
        else:
            limit = min(source.get("maxBytes", MAX_EMULATOR_SOURCE_BYTES), MAX_EMULATOR_SOURCE_BYTES)
            data = self.download(source["url"], source["sha256"], source.get("size"), max_bytes=limit)
        if not data:
            raise RegistryError(f"{entry['name']} has an empty runnable source file")
        return data


def _json(data: bytes, label: str):
    try:
        return json.loads(data.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise RegistryError(f"{label} is not valid JSON: {exc}") from exc


def _atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        temp.write(data)
    os.replace(temp.name, path)
