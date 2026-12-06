"""Shared API for the CLI, desktop app, and embedding applications."""
import json
from urllib.request import urlopen
from pathlib import Path

from .core import load, order, resolved_sources, iter_local_references, resolve_local_path, _resolve_project_path
from .rom_archive import ROM_PLATFORMS as LOCAL_GAME_PLATFORMS, game_file

LIFECYCLE_ACTIONS = frozenset({"up", "ps", "status", "logs", "stop", "down", "instances"})


def execute(path, action="config", names=(), instance=None, new_instance=False):
    """Run one action.

    ``instance`` selects which copy of the project a lifecycle action targets
    (default instance ``"1"``); ``new_instance=True`` with ``up`` starts another
    independent copy. ``action="ls"`` ignores ``path`` and returns JSON for
    every Game Composer instance Kiri knows about.
    """
    if action == "ls":
        from .runtime import list_all
        return json.dumps(list_all(), indent=2)
    path = Path(path).resolve()
    if action == "config":
        project = load(path)
        selected = order(project, names or None)
        services = {s: project["services"][s] for s in selected}
        # "x-resolved" is not part of the manifest: it shows where each path
        # resolves on this machine and where each URL is cached once verified.
        resolved = resolved_sources({**project, "services": services}, path.parent)
        return json.dumps({**project, "services": services, "x-resolved": resolved}, indent=2)
    if action not in LIFECYCLE_ACTIONS:
        raise ValueError(f"Unknown action: {action}")
    from .runtime import invoke
    if instance or new_instance:
        return invoke(path, action, names, instance=instance or None, new_instance=bool(new_instance))
    return invoke(path, action, names)


# ------------------------------------------------------------------ registry
# JSON entry points for the desktop app and SDKs.  ``request`` returns an
# envelope {"ok": true, "data": ...} or {"ok": false, "error": {type, message}}.
REGISTRY_OPERATIONS = (
    "registry.catalog", "registry.list", "registry.preview",
    "library.list", "library.add", "library.addLocalGame", "library.addLocalFolder", "library.updateGame",
    "library.remove", "library.favorite",
    "manifest.validate", "sandbox.checkName", "sandbox.planTemplate", "sandbox.compose",
    "sandbox.create", "sandbox.list", "sandbox.get", "sandbox.readManifest", "sandbox.saveManifest",
    "manifest.parse", "manifest.dump", "manifest.import", "sandbox.export", "sandbox.duplicate",
    "library.detectLocalGame", "sandbox.createLocal",
    "library.addConsole", "library.addController", "library.updateItem",
    "library.addFromUrl", "library.addUpload", "library.findByUrl", "library.findBySha256",
    "library.inspectUrl", "sandbox.composeFromUrls", "sandbox.createFromUrls",
    "library.cover", "library.addSource", "sandbox.planTemplateSource", "sandbox.createFromTemplateSource",
)

def _dedupe(items):
    seen, result = set(), []
    for item in items:
        key = item.get("id")
        if key in seen:
            continue
        seen.add(key)
        result.append(item)
    return result


def _local_game(path, title, console_id, registry, library):
    """Describe the ROM the sandbox will use, without writing to the library."""
    from .library import file_sha256, safe_file_name
    rom_path = Path(path).expanduser().resolve()
    if not rom_path.is_file():
        raise ValueError("Choose a ROM file from disk.")
    console = library.console_entry(console_id, registry)
    with game_file(rom_path, console["platform"]) as rom:
        return {"id": "local-preview", "source": "local", "title": title or rom.stem,
                "platform": console["platform"], "fileName": safe_file_name(rom.name),
                "sha256": file_sha256(rom)}


def _import_missing_files(document, base):
    """Path sources that cannot be satisfied on this machine: [{path, sha256, reason}]."""
    from .library import file_sha256
    missing = []
    for label, source, key, directory in iter_local_references(document):
        value = source[key]
        candidate = None
        if base is not None or value.startswith("/"):
            normalized = _resolve_project_path(base or Path.cwd(), value, label, must_exist=False,
                                               directory=directory, allow_absolute=True)
            candidate = resolve_local_path(base or Path.cwd(), normalized)
        digest = source.get("sha256") if key == "path" else None
        reason = None
        if candidate is None or not candidate.exists():
            reason = "missing"
        elif directory is True and not candidate.is_dir() or directory is False and not candidate.is_file():
            reason = "type"
        elif digest and (not candidate.is_file() or file_sha256(candidate) != digest.lower()):
            reason = "checksum"
        if reason:
            missing.append({"path": value, "sha256": digest, "reason": reason})
    return missing


def _url_assets(payload, registry, library):
    """Fetch, verify and persist both URL assets before any sandbox is written."""
    from .local_catalog import N64_PLATFORM
    from .library import MAX_EMULATOR_BYTES
    console_id = payload.get("consoleId")
    platform = payload.get("platform") or (library.console_entry(console_id, registry)["platform"] if console_id else N64_PLATFORM)
    emulator = library.add_from_url(
        payload["emulatorUrl"], kind="console", name=payload.get("emulatorName") or "gopher64",
        platform=platform, console_id=payload.get("consoleId"), registry=None,
        sha256=payload.get("emulatorSha256"), size=payload.get("emulatorSize"),
        license=payload.get("emulatorLicense") or "GPL-3.0",
        max_bytes=payload.get("emulatorMaxBytes") or MAX_EMULATOR_BYTES,
    )
    game = library.add_from_url(
        payload["gameUrl"], kind="game", name=payload.get("title"),
        platform=platform, console_id=payload.get("consoleId"), registry=None,
        sha256=payload.get("gameSha256"), size=payload.get("gameSize"),
        license=payload.get("gameLicense"),
    )
    return emulator, game


def _compose_url_assets(payload, registry, library, emulator, game):
    """Manifest preview from already inspected sources; no project is written."""
    from .local_catalog import N64_CONSOLE_ID, N64_CONTROLLER_ID
    from .preview import compose, validate_text
    from .sandboxes import _dump_yaml, slugify
    console_id = payload.get("consoleId") or N64_CONSOLE_ID
    controller_id = payload.get("controllerId") or N64_CONTROLLER_ID
    parts = library.resolve_parts(console_id, controller_id, payload.get("mapping"))
    from urllib.parse import urlsplit
    rom = game.get("rom")
    named_zip = urlsplit(game["url"]).path.lower().endswith(".zip")
    if named_zip and not rom:
        raise ValueError("Inspect the game ZIP before composing. The manifest must use its extracted ROM.")
    platform = payload.get("platform") or library.console_entry(console_id, registry)["platform"]
    descriptor = {"id": "url-game", "title": payload.get("title") or (rom and Path(rom["fileName"]).stem) or "URL game",
                  "platform": rom["platform"] if rom else platform, "fileName": rom["fileName"] if rom else game["fileName"]}
    composed = compose(registry, name=slugify(payload.get("name") or "new-sandbox"), game=descriptor, **parts)
    service = composed["document"]["services"][composed["service"]]
    service["emulator"]["source"] = {"url": emulator["url"], "sha256": emulator["sha256"],
                                     "maxBytes": payload.get("emulatorMaxBytes") or 128 * 1024 ** 2}
    if rom:
        service["game"]["source"] = {"path": f"./assets/{rom['fileName']}", "sha256": rom["sha256"]}
    else:
        service["game"]["source"] = {"url": game["url"], "sha256": game["sha256"],
                                     "maxBytes": min(payload.get("gameMaxBytes") or 2 * 1024 ** 3,
                                                     8 * 1024 ** 3 - 1)}
    text = _dump_yaml(composed["document"])
    checked = validate_text(text)
    return {"manifestText": text, "ok": checked["ok"], "errors": checked["errors"]}


def _context(payload):
    from .library import Library
    from .registry import Registry, cache_dir, data_dir
    from .sandboxes import Sandboxes
    registry = Registry(
        index_url=payload.get("registryUrl") or Registry().index_url,
        cache=Path(payload["cacheDir"]) if payload.get("cacheDir") else cache_dir(),
    )
    root = Path(payload["dataDir"]) if payload.get("dataDir") else data_dir()
    return registry, Library(root), Sandboxes(registry=registry, root=root)


def _dispatch(operation, p):
    from .preview import compose, preview, validate_text
    registry, library, sandboxes = _context(p)
    if operation == "registry.catalog":
        catalog = registry.catalog(refresh=bool(p.get("refresh")))
        index = catalog["index"]
        return {**{k: v for k, v in catalog.items() if k != "index"},
                "entries": index["entries"], "kinds": index.get("kinds"), "policy": index.get("policy")}
    if operation == "registry.list":
        return registry.entries(p.get("kind"), p.get("query", ""), p.get("platform"))
    if operation == "registry.preview":
        return preview(registry, p["kind"], p["id"])
    if operation == "library.list":
        return library.load()
    if operation == "library.cover":
        return library.cover_data(p["id"])
    if operation == "library.add":
        if p["kind"] == "console":
            registry.source_bytes(registry.entry("console", p["id"]))
        return library.add_from_registry(registry, p["kind"], p["id"], favorite=p.get("favorite", True))
    if operation == "library.addFromUrl":
        return library.add_from_url(
            p["url"], kind=p.get("kind", "game"), name=p.get("name"),
            title=p.get("title"), console_id=p.get("consoleId"), platform=p.get("platform"),
            registry=registry if p.get("consoleId") else None, sha256=p.get("sha256"),
            size=p.get("size"), license=p.get("license"), max_bytes=p.get("maxBytes"),
        )
    if operation == "library.addSource":
        from .library_sources import add_source
        return add_source(library, registry, p["kind"], url=p.get("url") or None, sha256=p.get("sha256") or None,
                          path=p.get("path") or None, name=p.get("name") or None, base_id=p.get("baseId"),
                          console_id=p.get("consoleId"), max_bytes=p.get("maxBytes"), notes=p.get("notes", ""))
    if operation == "sandbox.planTemplateSource":
        from . import template_sources
        return template_sources.plan(sandboxes, p.get("source") or {})
    if operation == "sandbox.createFromTemplateSource":
        from . import template_sources
        return template_sources.create(sandboxes, p.get("source") or {}, p["name"], p.get("description", ""),
                                       manifest_text=p.get("manifestText"), start=bool(p.get("start")))
    if operation == "library.addUpload":
        return library.add_uploaded_file(p["path"], kind=p.get("kind", "game"), name=p.get("name"),
                                         console_id=p.get("consoleId"),
                                         registry=registry if p.get("consoleId") else None)
    if operation == "library.inspectUrl":
        return library.inspect_url(p["url"], kind=p.get("kind"), max_bytes=p.get("maxBytes") or 128 * 1024 ** 2)
    if operation == "library.findByUrl":
        return library.catalog.find_by_url(p.get("kind"), p["url"])
    if operation == "library.findBySha256":
        return library.catalog.find_by_sha256(p["kind"], p["sha256"])
    if operation == "library.addLocalGame":
        return library.add_local_game(p["path"], title=p.get("title"), console_id=p["consoleId"], registry=registry,
                                      cover_path=p.get("coverPath"), notes=p.get("notes", ""))
    if operation == "library.detectLocalGame":
        candidate = Path(p["path"]).expanduser().resolve()
        if not candidate.is_file():
            raise ValueError("Choose a ROM file from disk.")
        with game_file(candidate) as rom:
            title, extension, zipped = rom.stem, rom.suffix.lower(), rom != candidate
        platform = LOCAL_GAME_PLATFORMS.get(extension)
        consoles = registry.entries("console")
        matching = [entry for entry in consoles if entry.get("platform") == platform] if platform else []
        controllers = [entry for entry in registry.entries("controller")
                       if platform in entry.get("defaultMapping", {})] if platform else []
        known_consoles = [entry for entry in library.load().get("consoles", [])
                          if entry.get("platform") == platform] if platform else []
        if zipped and not matching and not known_consoles:
            raise ValueError(f"No installed console supports this ZIP's {platform} ROM.")
        # Preserve the full console list for plain files with no known extension.
        known_controllers = [entry for entry in library.load().get("controllers", [])
                             if entry.get("source") == "config" and platform in entry.get("platforms", [])] if platform else []
        return {"path": str(candidate), "title": title, "extension": extension, "archive": zipped,
                "platform": platform, "consoles": _dedupe(known_consoles + matching) or consoles,
                "controllers": _dedupe(known_controllers + controllers) or registry.entries("controller")}
    if operation == "library.addLocalFolder":
        return library.add_local_folder(p["path"], console_id=p["consoleId"], registry=registry)
    if operation == "library.updateGame":
        return library.update_game(p["id"], registry, **p.get("fields", {}))
    if operation == "library.remove":
        library.remove(p["kind"], p["id"])
        return library.load()
    if operation == "library.addConsole":
        return library.add_console_config(registry, base_id=p["baseId"], name=p.get("name"), settings=p.get("settings"))
    if operation == "library.addController":
        return library.add_controller_config(registry, base_id=p["baseId"], name=p.get("name"),
                                             gamepads=p.get("gamepads"), mapping=p.get("mapping"))
    if operation == "library.updateItem":
        if p["kind"] == "game":
            return library.update_game(p["id"], registry, **p.get("fields", {}))
        return library.update_config(p["kind"], p["id"], registry, **p.get("fields", {}))
    if operation == "library.favorite":
        return library.set_favorite(p["kind"], p["id"], bool(p.get("favorite", True)))
    if operation == "manifest.validate":
        checked = validate_text(p["text"])
        return {"ok": checked["ok"], "errors": checked["errors"]}
    if operation == "manifest.parse":
        checked = validate_text(p["text"])
        return {"ok": checked["ok"], "document": checked["document"], "errors": checked["errors"]}
    if operation == "manifest.dump":
        from .sandboxes import _dump_yaml
        document = p["document"]
        text = _dump_yaml(document)
        checked = validate_text(text)
        return {"manifestText": text, "ok": checked["ok"], "errors": checked["errors"]}
    if operation == "manifest.import":
        if p.get("url"):
            if not p["url"].startswith("https://"):
                raise ValueError("manifest URL must use HTTPS")
            with urlopen(p["url"], timeout=15) as response:
                raw = response.read(2 * 1024 * 1024 + 1)
            if len(raw) > 2 * 1024 * 1024:
                raise ValueError("manifest exceeds 2 MiB")
            text = raw.decode("utf-8")
        else:
            text = Path(p["path"]).expanduser().read_text(encoding="utf-8")
        checked = validate_text(text)
        base = Path(p["baseDir"]).expanduser() if p.get("baseDir") else (
            Path(p["path"]).expanduser().parent if p.get("path") else None)
        missing = _import_missing_files(checked["document"], base) if checked["ok"] else []
        return {"manifestText": text, "ok": checked["ok"], "errors": checked["errors"], "missingFiles": missing}
    if operation == "sandbox.checkName":
        return sandboxes.check_name(p.get("name", ""))
    if operation == "sandbox.planTemplate":
        return sandboxes.plan_template(p["templateId"], overrides=p.get("overrides"), manifest_text=p.get("manifestText"))
    if operation == "sandbox.compose":
        if p.get("localPath"):
            game = _local_game(p["localPath"], p.get("title"), p["consoleId"], registry, library)
        else:
            game = sandboxes._game(p["gameId"], library)
        parts = library.resolve_parts(p.get("consoleId"), p.get("controllerId"), p.get("mapping"))
        from .sandboxes import slugify
        # Same slug Create writes, so the preview name matches the project that would be made.
        composed = compose(registry, name=slugify(p["name"]) if p.get("name") else "new-sandbox", game=game, **parts)
        if p.get("localPath"):
            composed["document"]["services"][composed["service"]]["game"]["source"]["sha256"] = game["sha256"]
        from .sandboxes import _dump_yaml
        text = _dump_yaml(composed["document"])
        return {"manifestText": text, **{k: v for k, v in validate_text(text).items() if k != "document"}}
    if operation == "sandbox.create":
        common = dict(start=bool(p.get("start")))
        if p.get("templateId"):
            return sandboxes.create_from_template(p["templateId"], p["name"], p.get("description", ""),
                                                  overrides=p.get("overrides"), manifest_text=p.get("manifestText"), **common)
        return sandboxes.create_from_parts(p["name"], p.get("description", ""), console_id=p["consoleId"],
                                           game_id=p["gameId"], controller_id=p["controllerId"],
                                           mapping=p.get("mapping"), overrides=p.get("overrides"),
                                           library=library, manifest_text=p.get("manifestText"), **common)
    if operation == "sandbox.composeFromUrls":
        emulator = {"url": p["emulatorUrl"], "sha256": p["emulatorSha256"], "fileName": "emulator"}
        game = {"url": p["gameUrl"], "sha256": p["gameSha256"], "fileName": "game"}
        if p.get("gameRom"):
            game["rom"] = p["gameRom"]
        return _compose_url_assets(p, registry, library, emulator, game)
    if operation == "sandbox.createFromUrls":
        emulator, game = _url_assets(p, registry, library)
        from .local_catalog import N64_CONSOLE_ID, N64_CONTROLLER_ID
        return sandboxes.create_from_url_assets(
            p["name"], p.get("description", ""), emulator=emulator, game=game,
            console_id=p.get("consoleId") or N64_CONSOLE_ID,
            controller_id=p.get("controllerId") or N64_CONTROLLER_ID,
            mapping=p.get("mapping"), library=library, manifest_text=p.get("manifestText"),
            start=bool(p.get("start")))
    if operation == "sandbox.createLocal":
        game = library.add_local_game(p["romPath"], title=p.get("title"), console_id=p["consoleId"],
                                      registry=registry, cover_path=p.get("coverPath"), notes=p.get("notes", ""))
        return sandboxes.create_from_parts(p["name"], p.get("description", ""), console_id=p["consoleId"],
                                           game_id=game["id"], controller_id=p["controllerId"], mapping=p.get("mapping"),
                                           overrides=p.get("overrides"), library=library, manifest_text=p.get("manifestText"), start=bool(p.get("start")))
    if operation == "sandbox.list":
        return sandboxes.list()
    if operation == "sandbox.get":
        return sandboxes.get(p["id"])
    if operation == "sandbox.readManifest":
        return sandboxes.read_manifest(p["id"])
    if operation == "sandbox.saveManifest":
        return sandboxes.save_manifest(p["id"], p["text"])
    if operation == "sandbox.export":
        return sandboxes.export_manifest(p["id"], p["path"], copy_files=bool(p.get("copyFiles", True)))
    if operation == "sandbox.duplicate":
        return sandboxes.duplicate(p["id"], p["name"], p.get("description", ""))
    raise ValueError(f"Unknown operation: {operation}")


def request(operation, payload=None):
    """Run one registry/library/sandbox operation and return a JSON-safe envelope."""
    if operation not in REGISTRY_OPERATIONS:
        return {"ok": False, "error": {"type": "ValueError", "message": f"Unknown operation: {operation}"}}
    if payload is not None and not isinstance(payload, dict):
        return {"ok": False, "error": {"type": "TypeError", "message": "payload must be an object"}}
    try:
        return {"ok": True, "data": _dispatch(operation, payload or {})}
    except KeyError as exc:
        return {"ok": False, "error": {"type": "KeyError", "message": f"missing field {exc.args[0]!r}"}}
    except (ValueError, OSError, RuntimeError) as exc:
        return {"ok": False, "error": {"type": type(exc).__name__, "message": str(exc)}}


def request_json(operation, payload_json="{}"):
    """String in, string out: used by the desktop bridge (``python -c``)."""
    try:
        payload = json.loads(payload_json or "{}")
    except json.JSONDecodeError as exc:
        return json.dumps({"ok": False, "error": {"type": "JSONDecodeError", "message": str(exc)}})
    return json.dumps(request(operation, payload))
