"""Shared API for the CLI, desktop app, and embedding applications."""
import json
from pathlib import Path

from .core import load, order


def execute(path, action="config", names=()):
    path = Path(path).resolve()
    if action == "config":
        project = load(path)
        selected = order(project, names or None)
        return json.dumps({**project, "services": {s: project["services"][s] for s in selected}}, indent=2)
    if action not in {"up", "ps", "status", "logs", "stop", "down"}:
        raise ValueError(f"Unknown action: {action}")
    from .runtime import invoke
    return invoke(path, action, names)
