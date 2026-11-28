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
