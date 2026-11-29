"""Read-only previews of registry entries and composed manifests.

A preview downloads and verifies what it needs (into the cache only) and
returns plain data for the UI.  It never writes a project, builds an image or
starts a sandbox.
"""
from __future__ import annotations

import copy
import hashlib

from .core import ManifestError, order, parse_text, schema_problems, validate_document
from .registry import Registry, RegistryError

DEFAULT_STORAGE = {"saves": "./data/saves", "writable": "./data/user"}
DEFAULT_LIFECYCLE = {"restart": "never", "stopGraceSeconds": 3}


def validate_text(text: str) -> dict:
    """Parse and validate manifest text. Returns {ok, document, errors:[{path, message}]}."""
    try:
        document = parse_text(text)
    except ManifestError as exc:
        return {"ok": False, "document": None, "errors": [{"path": "<yaml>", "message": str(exc)}]}
    if not isinstance(document, dict):
        return {"ok": False, "document": None, "errors": [{"path": "<root>", "message": "manifest root must be an object"}]}
    problems = schema_problems(document)
    if not problems:
        try:
            validate_document(document)
        except ManifestError as exc:
            problems = [{"path": "<root>", "message": str(exc)}]
    return {"ok": not problems, "document": document if not problems else None, "errors": problems}


def summarize(document: dict) -> list[dict]:
    """Per-service facts the UI shows: console, game, resources, controls, network, ports."""
    services = []
    for name in order(document):
        service = document["services"][name]
        game_source = service["game"].get("source", {})
        services.append({
            "name": name,
            "console": service["console"],
            "game": {"title": service["game"].get("title", ""), "platform": service["game"].get("platform"),
                     "source": "url" if "url" in game_source else "path",
                     "location": game_source.get("url") or game_source.get("path")},
            "emulator": service["emulator"].get("source", {}).get("url") or service["emulator"].get("source", {}).get("path"),
            "resources": service["resources"],
            "controls": service["controls"],
            "network": service["network"]["mode"],
            "outputs": service["outputs"],
            "port": service["outputs"].get("port"),
            "lifecycle": service["lifecycle"],
            "dependsOn": service.get("depends_on", []),
            "build": service["environment"].get("build"),
        })
    return services


def preview(registry: Registry, kind: str, entry_id: str) -> dict:
    """Everything the UI needs to show one entry. Creates nothing."""
    entry = registry.entry(kind, entry_id)
    catalog = registry.catalog()
    result = {"kind": kind, "entry": entry, "catalogState": catalog["state"], "catalogMessage": catalog["message"]}
    if kind == "template":
        text = registry.file(entry["manifest"]).decode("utf-8")
        checked = validate_text(text)
        result.update({
            "manifestText": text,
            "manifestSha256": entry["manifest"]["sha256"],
            "validation": {"ok": checked["ok"], "errors": checked["errors"]},
            "services": summarize(checked["document"]) if checked["ok"] else [],
            "assets": entry.get("assets", []),
            "files": entry.get("files", []),
            "totalSize": entry.get("size"),
        })
    elif kind == "game":
        result["compatibleConsoles"] = [registry.entry("console", c) for c in entry.get("consoles", [])]
        result["compatibleControllers"] = [c for c in registry.entries("controller") if entry.get("platform") in c.get("defaultMapping", {})]
        result["cover"] = registry.file(entry["cover"]).decode("utf-8") if entry.get("cover") else None
    elif kind == "console":
        result["games"] = [g for g in registry.entries("game") if entry_id in g.get("consoles", [])]
        result["controllers"] = [c for c in registry.entries("controller") if entry.get("platform") in c.get("defaultMapping", {})]
        result["icon"] = registry.file(entry["icon"]).decode("utf-8") if entry.get("icon") else None
    elif kind == "controller":
        result["layoutSvg"] = registry.file(entry["layout"]).decode("utf-8") if entry.get("layout") else None
        result["consoles"] = [c for c in registry.entries("console") if c.get("platform") in entry.get("defaultMapping", {})]
    return result


def controller_mapping(controller: dict, platform: str, supported: list[str], override: dict | None = None) -> dict:
    defaults = controller.get("defaultMapping", {})
    mapping = dict(defaults.get(platform) or next(iter(defaults.values()), {}))
    mapping = {button: target for button, target in mapping.items() if not supported or button in supported}
    for button, target in (override or {}).items():
        if supported and button not in supported:
            raise RegistryError(f"{button!r} is not a button on this console")
        if target in (None, ""):
            mapping.pop(button, None)
        else:
            mapping[button] = target
    return mapping


def compose(registry: Registry, *, name: str, console_id: str, game: dict, controller_id: str,
            mapping: dict | None = None, console_settings: dict | None = None, gamepads: int | None = None,
            lenient_mapping: bool = False, controller_entry: dict | None = None, emulator_item: dict | None = None,
            build_item: dict | None = None, profile_item: dict | None = None) -> dict:
    """Build a manifest from console + game + controller (registry ids or a library game).

    ``game`` is {"title", "platform", "fileName", ...}; the ROM ends up at ./assets/<fileName>.
    ``console_settings`` ({cpus, memory, port, network}) and ``gamepads`` come
    from a saved library configuration. ``lenient_mapping`` drops saved buttons
    this console does not have instead of failing (a SNES pad used on a NES).
    ``emulator_item``/``build_item``/``profile_item`` are Library items added
    from a URL or a path (see ``library_sources``): a URL item keeps its
    pinned URL in the manifest, a local item becomes a './' copy in the
    project. Returns {"document", "files", "service", "local", "seed"}
    without writing anything: ``local`` lists (host path, project target)
    copies and ``seed`` lists (stored file, sha256, file name) cache seeds.
    """
    console = registry.entry("console", console_id)
    controller = controller_entry or registry.entry("controller", controller_id)
    platform = console["platform"]
    if game.get("platform") and game["platform"] != platform:
        raise RegistryError(f"{game.get('title', 'game')} is a {game['platform']} game; {console['name']} runs {platform}")
    fragment = copy.deepcopy(console["manifest"])
    supported = console.get("supportedControls", [])
    if lenient_mapping and mapping and supported:
        mapping = {button: target for button, target in mapping.items() if button in supported}
    service = {
        "console": {"platform": platform, "model": console.get("model", "")},
        "environment": fragment["environment"],
        "emulator": fragment["emulator"],
        "game": {"title": game["title"], "platform": platform, "source": {"path": f"./assets/{game['fileName']}"}},
        "controls": {"gamepads": controller.get("gamepads", 1) if gamepads is None else gamepads,
                     "mapping": controller_mapping(controller, platform, supported, mapping)},
        "resources": fragment.get("resources", {"cpus": 1, "memory": "256MiB"}),
        "storage": dict(DEFAULT_STORAGE),
        "network": {"mode": "bridge"},
        "outputs": fragment.get("outputs", {"video": "browser-local", "audio": "browser-local"}),
        "lifecycle": dict(DEFAULT_LIFECYCLE),
    }
    settings = console_settings or {}
    if "cpus" in settings:
        service["resources"] = {**service["resources"], "cpus": settings["cpus"]}
    if "memory" in settings:
        service["resources"] = {**service["resources"], "memory": settings["memory"]}
    if "port" in settings:
        service["outputs"] = {**service["outputs"], "port": settings["port"]}
    if "network" in settings:
        service["network"] = {"mode": settings["network"]}
    document = {"apiVersion": "gamecomposer.dev/v0.2", "name": name, "runtime": {"engine": "kiri"},
                "services": {platform: service}}
    prefix = console["buildContext"].rstrip("/") + "/"
    files = [{**item, "target": "image/" + item["path"][len(prefix):]}
             for item in console.get("files", []) if item["path"].startswith(prefix)]
    local: list = []
    seed: list = []
    if build_item:
        service["environment"] = {**service["environment"], "build": "./image"}
        service["environment"].pop("image", None)
        files = []
        local.append((build_item["buildPath"], "image"))
    for item, field, folder in ((emulator_item, "emulator", "assets"), (profile_item, "profile", "controller")):
        if not item:
            continue
        if item.get("source") == "url":
            source = {"url": item["url"], "sha256": item["sha256"], "maxBytes": max(int(item.get("size") or 1), 1)}
            seed.append((item["storedPath"], item["sha256"], _url_name(item["url"])))
        else:
            source = {"path": f"./{folder}/{item['fileName']}", "sha256": item["sha256"]}
            local.append((item["storedPath"], f"{folder}/{item['fileName']}"))
        if field == "emulator":
            service["emulator"] = {**service["emulator"], "source": source}
        else:
            service["controls"] = {**service["controls"], "profile": source}
    return {"document": document, "files": files, "service": platform, "local": local, "seed": seed}


def _url_name(url: str) -> str:
    from pathlib import PurePosixPath
    from urllib.parse import unquote, urlparse
    return PurePosixPath(unquote(urlparse(url).path)).name or "asset"


def manifest_sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
