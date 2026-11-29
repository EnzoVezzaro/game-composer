"""Additively install the catalog seed into the live Game Composer data folder.

This writes only new rows through the real ``Library`` API (SQLite source of
truth plus the ``library.json`` mirror).  Existing entries are never removed or
edited.  Run once on the user's machine:

    PYTHONPATH=<repo> python tests/catalog_seed/install_live.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent.parent
if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))

from gamecomposer import catalog_seed  # noqa: E402
from gamecomposer.library import Library  # noqa: E402
from gamecomposer.registry import Registry, cache_dir, data_dir  # noqa: E402


def main() -> int:
    root = Path(data_dir())
    registry = Registry(cache=cache_dir())
    library = Library(root)
    sections = ("consoles", "games", "controllers")
    snapshot = library.load()
    before = {k: len(snapshot[k]) for k in sections}
    installed = catalog_seed.install(library, registry)
    expanded = catalog_seed.install_expansion(library, registry)
    for section in sections:
        installed[section] = [*installed[section], *expanded[section]]
    snapshot = library.load()
    after = {k: len(snapshot[k]) for k in sections}
    print(json.dumps({"dataDir": str(root), "catalogDb": str(library.catalog.path),
                      "added": {k: len(v) for k, v in installed.items()},
                      "before": before, "after": after}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
