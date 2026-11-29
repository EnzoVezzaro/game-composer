"""Additive, registry-shaped catalog staged in ``registry-staging/``.

The entries use the public registry format (one ``kind`` field per entry and
path/size/SHA-256 pins for every file).  They are merged into the default
catalog at read time, exactly like ``local_catalog.py`` merges the N64 entry,
so the remote index and its pinned digest stay untouched.

Local files carry a ``localPath`` for ``Registry.file``; remote games carry a
pinned URL and SHA-256 for ``Registry.download``.  Publishing to the public
repository is a separate, owner-approved step.
"""
from __future__ import annotations

import copy
import json
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
STAGING = REPO / "registry-staging"
INDEX = STAGING / "index.json"


def load_index() -> dict:
    """Return the staged index with each local file annotated with localPath."""
    index = json.loads(INDEX.read_text(encoding="utf-8"))

    def annotate(item) -> None:
        if isinstance(item, dict):
            if all(key in item for key in ("path", "sha256", "size")):
                path = STAGING / str(item["path"])
                if path.is_file():
                    item["localPath"] = str(path)
            for value in item.values():
                annotate(value)
        elif isinstance(item, list):
            for value in item:
                annotate(value)

    for entry in index.get("entries", []):
        annotate(entry)
    return index


def entries() -> list[dict]:
    return load_index().get("entries", [])


def merge(index: dict) -> dict:
    """Return a copy of a registry index with staged entries appended once."""
    result = copy.deepcopy(index)
    existing = {(entry.get("kind"), entry.get("id")) for entry in result.get("entries", [])}
    for entry in entries():
        key = (entry["kind"], entry["id"])
        if key not in existing:
            result["entries"].append(entry)
            existing.add(key)
    return result


__all__ = ["STAGING", "INDEX", "load_index", "entries", "merge"]
