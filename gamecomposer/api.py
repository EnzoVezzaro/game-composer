"""Shared API for the CLI, desktop app, and embedding applications."""
import json
from pathlib import Path

from .core import load, order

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
        return json.dumps({**project, "services": {s: project["services"][s] for s in selected}}, indent=2)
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
)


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
    if operation == "library.add":
        return library.add_from_registry(registry, p["kind"], p["id"], favorite=p.get("favorite", True))
    if operation == "library.addLocalGame":
        return library.add_local_game(p["path"], title=p.get("title"), console_id=p["consoleId"], registry=registry,
                                      cover_path=p.get("coverPath"), notes=p.get("notes", ""))
    if operation == "library.addLocalFolder":
        return library.add_local_folder(p["path"], console_id=p["consoleId"], registry=registry)
    if operation == "library.updateGame":
        return library.update_game(p["id"], registry, **p.get("fields", {}))
    if operation == "library.remove":
        library.remove(p["kind"], p["id"])
        return library.load()
    if operation == "library.favorite":
        return library.set_favorite(p["kind"], p["id"], bool(p.get("favorite", True)))
    if operation == "manifest.validate":
        checked = validate_text(p["text"])
        return {"ok": checked["ok"], "errors": checked["errors"]}
    if operation == "sandbox.checkName":
        return sandboxes.check_name(p.get("name", ""))
    if operation == "sandbox.planTemplate":
        return sandboxes.plan_template(p["templateId"], overrides=p.get("overrides"), manifest_text=p.get("manifestText"))
    if operation == "sandbox.compose":
        game = sandboxes._game(p["gameId"], library)
        composed = compose(registry, name=p.get("name") or "new-sandbox", console_id=p["consoleId"], game=game,
                           controller_id=p["controllerId"], mapping=p.get("mapping"))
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
                                           library=library, **common)
    if operation == "sandbox.list":
        return sandboxes.list()
    if operation == "sandbox.get":
        return sandboxes.get(p["id"])
    if operation == "sandbox.readManifest":
        return sandboxes.read_manifest(p["id"])
    if operation == "sandbox.saveManifest":
        return sandboxes.save_manifest(p["id"], p["text"])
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
