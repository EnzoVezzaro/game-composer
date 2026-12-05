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
REGISTRY_COMMIT = "12df9d4f888a24ed72b9be245baa1535f74d8f9a"  # tag 2026.11.29.1
REGISTRY_INDEX_SHA256 = "5cff9d0bde961207dff53133eb3f8290e86eafd2fdd41ebd7c21aebe5e83b685"
DEFAULT_INDEX_URL = f"https://raw.githubusercontent.com/{REGISTRY_REPO}/{REGISTRY_COMMIT}/index.json"

KINDS = ("template", "console", "game", "controller")
ENTRY_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")
SHA256 = re.compile(r"^[0-9a-f]{64}$")
MAX_INDEX_BYTES = 4 * 1024 * 1024
MAX_FILE_BYTES = 32 * 1024 * 1024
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


def _check_kind_fields(entry: dict, label: str) -> None:
    """Shape checks for the optional per-kind fields of the expanded registry.

    Fields are checked only when present, so older indexes keep validating.
    """
    kind = entry["kind"]
    if "platform" in entry and (not isinstance(entry["platform"], str) or not entry["platform"]):
        raise RegistryError(f"{label}.platform must be a non-empty string")
    if "consoles" in entry and (not isinstance(entry["consoles"], list)
                                or not all(isinstance(c, str) and c for c in entry["consoles"])):
        raise RegistryError(f"{label}.consoles must be a list of ids")
    if kind == "console" and "core" in entry and (not isinstance(entry["core"], str) or not entry["core"]):
        raise RegistryError(f"{label}.core must be a non-empty string")
    if kind == "game" and "rom" in entry:
        rom = entry["rom"]
        if not isinstance(rom, dict) or not SHA256.match(str(rom.get("sha256", ""))):
            raise RegistryError(f"{label}.rom must have a 64-hex sha256")
        if rom.get("url") is not None and urlparse(str(rom["url"])).scheme != "https":
            raise RegistryError(f"{label}.rom.url must be https")
        if rom.get("path") is not None:
            safe_relative(str(rom["path"]), f"{label}.rom")
        if not rom.get("url") and not rom.get("path"):
            raise RegistryError(f"{label}.rom needs a url or a path")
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

    def _verified(self, url: str, sha256: str, size: int | None, label: str) -> bytes:
        if not SHA256.match(sha256 or ""):
            raise RegistryError(f"{label} has no valid sha256")
        blob = self._blob(sha256)
        if blob.is_file():
            data = blob.read_bytes()
            if _sha(data) == sha256:
                return data
        data = self.fetch(url)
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

    def download(self, url: str, sha256: str, size: int | None = None) -> bytes:
        """Download an upstream asset that is pinned by URL and SHA-256."""
        if urlparse(url).scheme != "https" and not url.startswith("file:"):
            raise RegistryError(f"upstream asset URL must be https: {url}")
        return self._verified(url, sha256, size, url)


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
