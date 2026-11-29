"""Add consoles, games and controllers to the Library from a URL or a local path.

One entry point, :func:`add_source`, takes exactly one of:

* ``url`` plus a required ``sha256`` pin: the bytes are fetched over HTTPS,
  checked against the pin, and stored in the content-addressed library store.
* ``path``: an absolute path on this computer (``~`` is expanded). A file is
  hashed and copied into the store; a console build-context folder is hashed
  in place. Nothing is uploaded and no network is used.

A console item always names a registry ``baseId``: the registry console that
supplies the runtime (image or build context) and the player. The URL or file
replaces that console's emulator core, or, for a folder, its build context.
A controller item is a controller *profile*: a JSON file shaped like a
registry controller entry (``name``, ``gamepads``, ``buttons``, ``targets``,
``defaultMapping``).
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import tempfile
import time
from pathlib import Path
from urllib.parse import unquote, urlparse

from .core import url_problem
from .library import (MAPPING_TARGET, MAX_EMULATOR_BYTES, Library, LibraryError, _gamepads, _title,
                      safe_file_name)
from .registry import Registry

SHA256 = re.compile(r"^[0-9a-fA-F]{64}$")
MAX_PROFILE_BYTES = 256 * 1024
MAX_BUILD_FILES = 2000
MAX_BUILD_BYTES = 512 * 1024 ** 2
FORMS = ("url", "path")


def check_form(url: str | None, path: str | None, sha256: str | None) -> str:
    """Validate the URL-or-path choice and return ``"url"`` or ``"path"``."""
    if bool(url) == bool(path):
        raise LibraryError("give either a URL or a path, not both")
    if url:
        problem = url_problem(url)
        if problem:
            raise LibraryError(f"source URL {problem}")
        if not sha256 or not SHA256.match(str(sha256)):
            raise LibraryError("a URL source needs its SHA-256 pin (64 hex characters)")
        return "url"
    return "path"


def local_path(value: str) -> Path:
    """An absolute local path from user input; relative or URL-looking input is rejected."""
    text = str(value or "").strip()
    if not text or "\0" in text:
        raise LibraryError("choose a file or folder")
    if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", text):
        raise LibraryError("this looks like a URL; switch to URL to use it")
    candidate = Path(text).expanduser()
    if not candidate.is_absolute():
        raise LibraryError(f"use an absolute path or the picker, not a relative path: {text}")
    resolved = candidate.resolve(strict=False)
    if not resolved.exists():
        raise LibraryError(f"not found on this computer: {resolved}")
    return resolved


def tree_sha256(folder: Path) -> tuple[str, int]:
    """Digest of every regular file in a folder by relative path and content."""
    digest = hashlib.sha256()
    count = total = 0
    for path in sorted(p for p in folder.rglob("*") if p.is_file() and not p.is_symlink()):
        relative = path.relative_to(folder).as_posix()
        if relative.startswith(".gamecomposer/"):
            continue
        count += 1
        total += path.stat().st_size
        if count > MAX_BUILD_FILES or total > MAX_BUILD_BYTES:
            raise LibraryError(f"{folder} is too large for a build context")
        digest.update(relative.encode("utf-8") + b"\0")
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    if not count:
        raise LibraryError(f"{folder} is empty")
    return digest.hexdigest(), total


def parse_profile(data: bytes, label: str) -> dict:
    """Validate a controller profile JSON and return its registry-shaped fields."""
    if not data or len(data) > MAX_PROFILE_BYTES:
        raise LibraryError(f"{label}: a controller profile must be 1 byte to {MAX_PROFILE_BYTES} bytes")
    try:
        profile = json.loads(data.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise LibraryError(f"{label} is not a JSON controller profile: {exc}") from exc
    if not isinstance(profile, dict):
        raise LibraryError(f"{label}: the profile must be a JSON object")
    buttons = profile.get("buttons") or []
    targets = profile.get("targets") or []
    mapping = profile.get("defaultMapping")
    if not isinstance(buttons, list) or not all(isinstance(b, str) and MAPPING_TARGET.match(b) for b in buttons):
        raise LibraryError(f"{label}: buttons must be a list of short names")
    if not isinstance(targets, list) or not all(isinstance(t, str) and MAPPING_TARGET.match(t) for t in targets):
        raise LibraryError(f"{label}: targets must be a list of short names")
    if not isinstance(mapping, dict) or not mapping:
        raise LibraryError(f"{label}: defaultMapping must map each platform to buttons")
    for platform, rows in mapping.items():
        if not isinstance(platform, str) or not MAPPING_TARGET.match(platform) or not isinstance(rows, dict):
            raise LibraryError(f"{label}: defaultMapping.{platform} must be a button -> target object")
        for button, target in rows.items():
            if buttons and button not in buttons:
                raise LibraryError(f"{label}: defaultMapping.{platform}.{button} is not in buttons")
            if not isinstance(target, str) or not MAPPING_TARGET.match(target) or (targets and target not in targets):
                raise LibraryError(f"{label}: defaultMapping.{platform}.{button} has an unknown target {target!r}")
    return {"name": _title(profile.get("name") or "", None, "controller name") if profile.get("name") else None,
            "gamepads": _gamepads(profile.get("gamepads", 1)),
            "buttons": list(buttons) or sorted({b for rows in mapping.values() for b in rows}),
            "targets": list(targets), "defaultMapping": mapping,
            "keyboardFallback": profile.get("keyboardFallback") if isinstance(profile.get("keyboardFallback"), dict) else None}


def _fetch_pinned(library: Library, url: str, sha256: str, max_bytes: int, fetcher=None) -> bytes:
    from .library import fetch_url
    fetch = fetcher or library.fetcher or (lambda target: fetch_url(target, max_bytes=max_bytes))
    data = fetch(url)
    if not isinstance(data, (bytes, bytearray)) or not data or len(data) > max_bytes:
        raise LibraryError(f"{url}: download must be between 1 byte and {max_bytes} bytes")
    actual = hashlib.sha256(data).hexdigest()
    if actual != sha256.lower():
        raise LibraryError(f"SHA-256 mismatch for {url}: expected {sha256.lower()}, got {actual}")
    return bytes(data)


def _store_bytes(library: Library, data: bytes, filename: str, max_bytes: int) -> tuple[Path, str, int]:
    library.store.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=library.store, prefix=".src-", delete=False) as temp:
        temp.write(data)
        temporary = Path(temp.name)
    try:
        renamed = temporary.with_name(safe_file_name(filename))
        os.replace(temporary, renamed)
        temporary = renamed
        return library._store_copy(temporary, max_bytes)
    finally:
        temporary.unlink(missing_ok=True)


def _console_base(registry: Registry, base_id: str | None) -> dict:
    if not base_id:
        raise LibraryError("choose the base console that provides the runtime and player")
    return registry.entry("console", base_id)


def add_source(library: Library, registry: Registry, kind: str, *, url: str | None = None,
               sha256: str | None = None, path: str | None = None, name: str | None = None,
               base_id: str | None = None, console_id: str | None = None, max_bytes: int | None = None,
               notes: str = "", fetcher=None) -> dict | list:
    """Add a console, game or controller from a pinned URL or a local path."""
    form = check_form(url, path, sha256)
    if kind == "game":
        if not console_id:
            raise LibraryError("choose the console this game runs on")
        if form == "url":
            return library.add_from_url(url, kind="game", name=name, console_id=console_id, registry=registry,
                                        sha256=sha256.lower(), max_bytes=max_bytes, fetcher=fetcher, notes=notes)
        target = local_path(path)
        if target.is_dir():
            return library.add_local_folder(target, console_id=console_id, registry=registry)
        return library.add_local_game(target, console_id=console_id, registry=registry, title=name, notes=notes)
    if kind == "console":
        return _add_console(library, registry, form, url=url, sha256=sha256, path=path, name=name,
                            base_id=base_id, max_bytes=max_bytes, fetcher=fetcher)
    if kind == "controller":
        return _add_controller(library, form, url=url, sha256=sha256, path=path, name=name, fetcher=fetcher)
    raise LibraryError(f"only consoles, games and controllers can be added from a URL or path, not {kind!r}")


def _add_console(library, registry, form, *, url, sha256, path, name, base_id, max_bytes, fetcher) -> dict:
    base = _console_base(registry, base_id)
    now = int(time.time())
    common = {"baseId": base_id, "platform": base["platform"], "model": base.get("model", ""),
              "favorite": False, "addedAt": now, "updatedAt": now, "settings": {}}
    if form == "url":
        item = library.add_from_url(url, kind="console", name=name or f"{base['name']} (URL core)",
                                    platform=base["platform"], sha256=sha256.lower(),
                                    max_bytes=max_bytes or MAX_EMULATOR_BYTES, fetcher=fetcher)
        if item.get("baseId") == base_id:
            return item
        return library._replace("consoles", {**item, **common, "role": "emulator", "favorite": item.get("favorite", False)})
    target = local_path(path)
    if target.is_dir():
        if not (target / "Dockerfile").is_file():
            raise LibraryError(f"a console folder is a build context and needs a Dockerfile: {target}")
        digest, size = tree_sha256(target)
        item = {"id": f"build-{digest[:12]}", "source": "local", "provenance": "folder", "role": "build",
                "name": _title(name or f"{base['name']} ({target.name})", None, "name"),
                "buildPath": str(target), "sha256": digest, "size": size, **common}
        return library._replace("consoles", item)
    stored, digest, size = library._store_copy(target, max_bytes or MAX_EMULATOR_BYTES)
    item = {"id": f"core-{digest[:12]}", "source": "local", "provenance": "file", "role": "emulator",
            "name": _title(name or f"{base['name']} ({target.name})", None, "name"),
            "storedPath": str(stored), "originalPath": str(target), "fileName": stored.name,
            "sha256": digest, "size": size, **common}
    return library._replace("consoles", item)


def _add_controller(library, form, *, url, sha256, path, name, fetcher) -> dict:
    if form == "url":
        data = _fetch_pinned(library, url, sha256, MAX_PROFILE_BYTES, fetcher)
        filename = Path(unquote(urlparse(url).path)).name or "controller.json"
        label, origin = url, {"url": url}
    else:
        target = local_path(path)
        if not target.is_file():
            raise LibraryError(f"a controller profile is one JSON file, not a folder: {target}")
        data = target.read_bytes()
        filename, label, origin = target.name, str(target), {"originalPath": str(target)}
    profile = parse_profile(data, label)
    stored, digest, size = _store_bytes(library, data, filename, MAX_PROFILE_BYTES)
    now = int(time.time())
    item = {"id": f"pad-{digest[:12]}", "source": form if form == "url" else "local",
            "provenance": "url" if form == "url" else "file",
            "name": _title(name or profile["name"] or Path(filename).stem, None, "name"),
            "storedPath": str(stored), "fileName": stored.name, "sha256": digest, "size": size,
            "gamepads": profile["gamepads"], "buttons": profile["buttons"], "targets": profile["targets"],
            "defaultMapping": profile["defaultMapping"], "platforms": sorted(profile["defaultMapping"]),
            "keyboardFallback": profile["keyboardFallback"], "mapping": {},
            "favorite": False, "addedAt": now, "updatedAt": now, **origin}
    return library._replace("controllers", item)


def is_source_item(item: dict | None) -> bool:
    """True for a console or controller added from a URL or a path."""
    return bool(item) and item.get("source") in ("url", "local") and (
        item.get("role") in ("emulator", "build") or "defaultMapping" in item)


def controller_entry(item: dict) -> dict:
    """A registry-shaped controller entry from a profile item, for ``compose``."""
    return {"kind": "controller", "id": item["id"], "name": item["name"], "gamepads": item.get("gamepads", 1),
            "buttons": item.get("buttons") or [], "targets": item.get("targets") or [],
            "defaultMapping": item.get("defaultMapping") or {}}


__all__ = ["add_source", "check_form", "controller_entry", "is_source_item", "local_path", "parse_profile",
           "tree_sha256", "FORMS"]
