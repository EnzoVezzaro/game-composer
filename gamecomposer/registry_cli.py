"""``registry`` subcommands: list, search, show and refresh the public registry.

Reached from ``gamecomposer.cli.main`` when the first argument is
``registry``.  Read-only: nothing here builds, creates or starts a sandbox.
Every command takes ``--json`` and then prints one object on stdout::

    {"state": "online" | "offline", "message": "...", "url": "...",
     "version": "...", "count": N, "entries": [...]}

``show`` prints ``{"state", ..., "entry": {...}}`` instead.
"""
from __future__ import annotations

import argparse
import json
import sys
from typing import Callable

from .registry import KINDS, Registry, RegistryError, RegistryUnavailable, entry_platforms

COLUMNS = ("KIND", "ID", "PLATFORM", "VERSION", "LICENSE", "NAME")


def _public(entry: dict) -> dict:
    """Entry without install-local keys (``localPath``) so output is portable."""
    if isinstance(entry, dict):
        return {k: _public(v) for k, v in entry.items() if k != "localPath"}
    if isinstance(entry, list):
        return [_public(v) for v in entry]
    return entry


def _envelope(catalog: dict, **extra) -> dict:
    return {"state": catalog["state"], "message": catalog["message"], "url": catalog["url"],
            "version": catalog.get("version"), **extra}


def _platform_cell(platforms: list[str]) -> str:
    if not platforms:
        return "-"
    return ",".join(platforms) if len(platforms) <= 3 else f"{len(platforms)} platforms"


def _table(entries: list[dict]) -> str:
    if not entries:
        return "no matching registry entries"
    rows = [COLUMNS] + [(e["kind"], e["id"], _platform_cell(entry_platforms(e)), e.get("version") or "-",
                         e.get("license") or "-", e["name"]) for e in entries]
    widths = [max(len(str(row[i])) for row in rows) for i in range(len(COLUMNS))]
    return "\n".join("  ".join(str(c).ljust(widths[i]) for i, c in enumerate(row)).rstrip() for row in rows)


def _detail(entry: dict) -> str:
    lines = [f"{entry['name']}  ({entry['kind']} {entry['id']})"]
    fields = [("version", entry.get("version")), ("publisher", entry.get("publisher")),
              ("license", entry.get("license")), ("platforms", ", ".join(entry_platforms(entry))),
              ("model", entry.get("model")), ("core", entry.get("core")),
              ("emulator", " ".join(filter(None, [(entry.get("emulator") or {}).get("name"),
                                                  (entry.get("emulator") or {}).get("version")]))),
              ("consoles", ", ".join(entry.get("consoles", [])) if entry["kind"] != "template" else ""),
              ("buttons", ", ".join(entry.get("buttons", []))),
              ("rom", (entry.get("rom") or {}).get("url") or (entry.get("rom") or {}).get("path")),
              ("source", entry.get("sourceUrl") or (entry.get("emulator") or {}).get("sourceUrl")),
              ("verified", "yes" if entry.get("verified") else "")]
    lines += [f"  {name:<10} {value}" for name, value in fields if value]
    if entry.get("description"):
        lines += ["", f"  {entry['description']}"]
    return "\n".join(lines)


def _parser(prog: str) -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog=prog, description="Browse the public Game Composer registry.")
    sub = parser.add_subparsers(dest="command", required=True)

    def common(p: argparse.ArgumentParser, *, filters: bool = True) -> None:
        p.add_argument("--json", action="store_true", help="print JSON for scripts")
        if filters:
            p.add_argument("--kind", choices=KINDS, help="only this kind of entry")
            p.add_argument("--platform", help="only entries for this platform, e.g. nes, gba, a2600, md, lynx, a5200")

    common(sub.add_parser("ls", help="list registry entries"))
    search = sub.add_parser("search", help="search ids, names, descriptions, platforms and tags")
    search.add_argument("text")
    common(search)
    show = sub.add_parser("show", help="show one entry")
    show.add_argument("id")
    show.add_argument("--kind", choices=KINDS, help="needed only when the id exists in two kinds")
    common(show, filters=False)
    common(sub.add_parser("refresh", help="fetch the index again and update the local cache"), filters=False)
    common(sub.add_parser("platforms", help="list platforms with their consoles, games and controllers"),
           filters=False)
    return parser


def _run(args: argparse.Namespace, registry: Registry) -> tuple[dict, str]:
    """Return (json payload, human text) for one parsed command."""
    if args.command == "refresh":
        catalog = registry.catalog(refresh=True)
        entries = catalog["index"]["entries"]
        counts = {kind: sum(1 for e in entries if e["kind"] == kind) for kind in KINDS}
        text = (f"registry {catalog['state']}: {len(entries)} entries "
                + ", ".join(f"{counts[k]} {k}s" for k in KINDS) + f"\n{catalog['url']}")
        return _envelope(catalog, count=len(entries), counts=counts), text
    catalog = registry.catalog()
    if args.command == "show":
        entry = registry.find(args.id, args.kind)
        return _envelope(catalog, entry=_public(entry)), _detail(entry)
    if args.command == "platforms":
        rows = registry.platforms()
        header = f"{'PLATFORM':<9} {'CONSOLES':>8} {'GAMES':>6} {'CONTROLLERS':>11} {'TEMPLATES':>9}"
        text = "\n".join([header] + [f"{r['platform']:<9} {len(r['consoles']):>8} {len(r['games']):>6} "
                                      f"{len(r['controllers']):>11} {len(r['templates']):>9}" for r in rows])
        return _envelope(catalog, count=len(rows), platforms=rows), text if rows else "no platforms"
    query = args.text if args.command == "search" else ""
    entries = registry.entries(args.kind, query, args.platform)
    return _envelope(catalog, count=len(entries), entries=_public(entries)), _table(entries)


def main(argv: list[str], *, prog: str = "kitty registry",
         registry_factory: Callable[[], Registry] = Registry) -> int:
    args = _parser(prog).parse_args(argv)
    try:
        payload, text = _run(args, registry_factory())
    except RegistryUnavailable as exc:
        print(f"{prog}: {exc}", file=sys.stderr)
        return 1
    except RegistryError as exc:
        print(f"{prog}: {exc}", file=sys.stderr)
        return 2
    if payload["state"] == "offline":
        print(payload["message"], file=sys.stderr)
    print(json.dumps(payload, indent=2) if args.json else text)
    return 0


__all__ = ["main"]
