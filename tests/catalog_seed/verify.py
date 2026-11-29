"""Build per-item evidence for the local catalog seed.

For every seeded console, game and controller this script calls the *real*
library / catalog / registry API through ``gamecomposer.api.request`` and
writes the response to ``evidence/<kind>-<id>.json``.  A PASS needs all of:

* the entry is returned by ``library.list`` and its row exists in
  ``catalog.sqlite3`` with the expected provenance and ``addedAt``;
* ``sandbox.compose`` returns a valid manifest for a platform-compatible
  triple that contains this entry (games additionally go through
  ``sandbox.create`` with ``start=False``, which copies the ROM and fully
  validates the written manifest);

so a PASS is backed by an API evidence file, never by a static check alone.

Two extra evidence files prove the owner's persistence rule: a value entered
by URL and a value entered as an uploaded file are both found again in the
SQLite catalog through ``library.findByUrl`` / ``findBySha256``.

Run:
    PYTHONPATH=<repo> python tests/catalog_seed/verify.py \
        --data-dir tests/catalog_seed/.data \
        --evidence-dir tests/catalog_seed/evidence
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent.parent
if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))

from gamecomposer import api, catalog_seed, library as library_module  # noqa: E402
from gamecomposer.library import Library  # noqa: E402
from gamecomposer.registry import Registry, cache_dir  # noqa: E402

ALLOWED_PROVENANCE = {"registry", "config", "url", "upload", "file"}
REGISTRY_GAME_FOR = {"nes": None, "snes": "pocket-bugs", "n64": "tortimer"}


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")


def platform_of(item: dict, registry: Registry, library: Library, kind: str) -> str:
    if kind == "console":
        return library.console_entry(item["id"], registry)["platform"]
    if kind == "game":
        return item.get("platform") or ""
    base = item.get("baseId")
    if base:
        return sorted(registry.entry("controller", base).get("defaultMapping", {}))[0]
    return sorted(registry.entry("controller", item["id"]).get("defaultMapping", {}))[0]


def controller_for(platform: str, registry: Registry) -> str:
    for identifier in catalog_seed.CONTROLLER_REGISTRY_IDS:
        entry = registry.entry("controller", identifier)
        if platform in entry.get("defaultMapping", {}):
            return identifier
    raise AssertionError(f"no registry controller maps platform {platform!r}")


def check_entry(kind: str, item: dict, library: Library, registry: Registry,
                games: list[dict], consoles: list[dict], controllers: list[dict],
                base: dict, evidence_dir: Path) -> dict:
    section = {"console": "consoles", "game": "games", "controller": "controllers"}[kind]
    identifier = item["id"]
    listed = api.request("library.list", base)
    listed_item = next((x for x in listed.get("data", {}).get(section, []) if x["id"] == identifier), None)
    row = library.catalog.row(identifier)
    platform = platform_of(item, registry, library, kind)

    # Pick a platform-compatible triple that includes this entry.
    game = identifier if kind == "game" else next(
        (g["id"] for g in games if g.get("platform") == platform), REGISTRY_GAME_FOR.get(platform))
    console = identifier if kind == "console" else next(
        (c["id"] for c in consoles if platform_of(c, registry, library, "console") == platform), None)
    controller = identifier if kind == "controller" else controller_for(platform, registry)
    if console is None or game is None or controller is None:
        raise AssertionError(f"no compatible triple for {kind}/{identifier} (platform={platform})")

    compose_payload = {**base, "name": f"compose-{kind}-{identifier}", "consoleId": console,
                       "controllerId": controller, "gameId": game}
    composed = api.request("sandbox.compose", compose_payload)

    created = None
    asset_ok = None
    if kind == "game":
        created_payload = {**base, "name": f"seed-{identifier}", "consoleId": console,
                           "controllerId": controller, "gameId": identifier}
        created = api.request("sandbox.create", created_payload)
        if created.get("ok"):
            import yaml
            manifest = Path(created["data"]["manifestPath"])
            document = yaml.safe_load(manifest.read_text(encoding="utf-8"))
            service = document["services"][platform]
            source = service["game"]["source"]
            asset = manifest.parent / source["path"][2:]
            asset_ok = (asset.is_file() and source.get("sha256") == item["sha256"]
                        and hashlib.sha256(asset.read_bytes()).hexdigest() == item["sha256"])

    checks = {
        "listed_in_library_api": listed.get("ok") is True and listed_item is not None,
        "row_in_sqlite_catalog": row is not None,
        "has_id_name": bool(item.get("id")) and bool(item.get("name")),
        "has_kind_or_platform": (kind == "game" and bool(item.get("platform")))
                                 or (kind == "controller" and bool(item.get("platform") or item.get("baseId")
                                                                   or item.get("defaultMapping")))
                                 or (kind == "console" and bool(item.get("platform") or item.get("baseId"))),
        "provenance_recorded": bool(row and row.get("provenance") in ALLOWED_PROVENANCE),
        "added_at_set": bool(item.get("addedAt") and int(item["addedAt"]) > 0),
        "file_digest_pinned": (not item.get("sha256")) or (
            bool(item.get("sha256")) and (item.get("size") in (None, len(Path(item["storedPath"]).read_bytes()))
                                         if item.get("storedPath") else True)),
        "compose_manifest_valid": composed.get("ok") is True and composed.get("data", {}).get("ok") is True
                                  and not composed.get("data", {}).get("errors"),
        "created_with_verified_rom": (created is None) or (created.get("ok") is True and asset_ok is True),
    }
    evidence = {
        "at": now(), "kind": kind, "id": identifier, "name": item.get("name"),
        "platform": platform, "provenance": row.get("provenance") if row else None,
        "sha256": item.get("sha256"), "size": item.get("size"), "addedAt": item.get("addedAt"),
        "library_item": item, "catalog_row": row, "checks": checks,
        "api_calls": {
            "library.list": {"ok": listed.get("ok")},
            "sandbox.compose": {"ok": composed.get("ok"),
                                "manifestValid": composed.get("data", {}).get("ok"),
                                "errors": composed.get("data", {}).get("errors"),
                                "payload": compose_payload},
            "sandbox.create": None if created is None else {
                "ok": created.get("ok"), "project": created.get("data", {}).get("id"),
                "manifestSha256": created.get("data", {}).get("manifestSha256"),
                "romSha256Verified": asset_ok},
        },
    }
    path = evidence_dir / f"{kind}-{identifier}.json"
    write_json(path, evidence)
    try:
        relative = str(path.relative_to(REPO))
    except ValueError:
        relative = str(path)
    evidence["evidencePath"] = relative
    evidence["status"] = "PASS" if all(checks.values()) else "FAIL"
    return evidence


def check_persistence(base: dict, evidence_dir: Path) -> dict:
    """Everything entered by URL or upload is persisted in the SQLite catalog."""
    root = Path(tempfile.mkdtemp(prefix="gc-persistence-", dir=base["dataDir"]))
    payload = {**base, "dataDir": str(root)}
    library_module.fetch_url = lambda url: b"url-entered-asset-" + sha(root.as_posix().encode()).encode()
    url = "https://example.test/seed/url-entered.nes"
    added_url = api.request("library.addFromUrl", {**payload, "url": url, "kind": "game",
                                                    "name": "URL-entered evidence"})
    found_url = api.request("library.findByUrl", {**payload, "kind": "game", "url": url})
    upload = root / "upload-entered.nes"
    upload.write_bytes(b"upload-entered-asset-" + sha(b"seed").encode())
    added_upload = api.request("library.addUpload", {**payload, "path": str(upload), "kind": "game",
                                                       "name": "Upload-entered evidence"})
    found_sha = api.request("library.findBySha256", {**payload, "kind": "game",
                                                      "sha256": added_upload.get("data", {}).get("sha256", "")})
    db = Library(root).catalog
    checks = {
        "url_entry_added": added_url.get("ok") is True,
        "url_entry_found_by_url": found_url.get("ok") is True and bool(found_url.get("data")),
        "url_row_in_sqlite": bool(db.find_by_url("game", url)),
        "upload_entry_added": added_upload.get("ok") is True,
        "upload_entry_found_by_sha256": found_sha.get("ok") is True and bool(found_sha.get("data")),
        "upload_row_in_sqlite": bool(db.find_by_sha256("game", added_upload.get("data", {}).get("sha256", ""))),
    }
    evidence = {"at": now(), "checks": checks,
                "api": {"library.addFromUrl": added_url, "library.findByUrl": found_url,
                        "library.addUpload": added_upload, "library.findBySha256": found_sha}}
    path = evidence_dir / "persistence-url-and-upload.json"
    write_json(path, evidence)
    try:
        relative = str(path.relative_to(REPO))
    except ValueError:
        relative = str(path)
    evidence["evidencePath"] = relative
    evidence["status"] = "PASS" if all(checks.values()) else "FAIL"
    return evidence


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", default=str(Path(__file__).parent / ".data"))
    parser.add_argument("--evidence-dir", default=str(Path(__file__).parent / "evidence"))
    parser.add_argument("--cache-dir", default=str(cache_dir()))
    args = parser.parse_args(argv)
    root = Path(args.data_dir).expanduser().resolve()
    evidence_dir = Path(args.evidence_dir).expanduser().resolve()
    # This is a dedicated verification directory, not the user's live library.
    # Start clean so previously created sandbox names cannot collide.
    if root.exists():
        import shutil
        shutil.rmtree(root)
    root.mkdir(parents=True, exist_ok=True)
    evidence_dir.mkdir(parents=True, exist_ok=True)

    registry = Registry(cache=Path(args.cache_dir).expanduser())
    library = Library(root)
    installed = catalog_seed.install(library, registry)
    base = {"dataDir": str(root), "cacheDir": args.cache_dir, "registryUrl": registry.index_url}

    results = []
    for kind, section in (("console", "consoles"), ("game", "games"), ("controller", "controllers")):
        for item in installed[section]:
            results.append(check_entry(kind, item, library, registry, installed["games"],
                                       installed["consoles"], installed["controllers"], base, evidence_dir))
    persistence = check_persistence(base, evidence_dir)

    rows = []
    for result in results:
        rows.append({"kind": result["kind"], "id": result["id"], "name": result["name"],
                     "provenance": result["provenance"], "status": result["status"],
                     "evidence": result["evidencePath"]})
    counts = {section: sum(1 for r in results if r["kind"] == kind and r["status"] == "PASS")
              for kind, section in (("console", "consoles"), ("game", "games"), ("controller", "controllers"))}
    report = {
        "at": now(), "dataDir": str(root), "evidenceDir": str(evidence_dir),
        "catalogDb": str(library.catalog.path), "registryUrl": registry.index_url,
        "counts": counts, "persistence": persistence, "items": rows,
        "status": "PASS" if all(c >= 10 for c in counts.values()) and persistence["status"] == "PASS" else "FAIL",
    }
    write_json(evidence_dir / "report.json", report)
    lines = ["# Local catalog seed — per-item verification", "",
             f"Generated {report['at']} · catalog `{report['catalogDb']}`", "",
             f"PASS counts: consoles {counts['consoles']}/10 · games {counts['games']}/10 · "
             f"controllers {counts['controllers']}/10", "",
             "| kind | id | name | provenance | status | evidence |",
             "| --- | --- | --- | --- | --- | --- |"]
    for row in rows:
        lines.append(f"| {row['kind']} | `{row['id']}` | {row['name']} | {row['provenance']} | "
                     f"{row['status']} | `{row['evidence']}` |")
    lines += ["", f"Persistence (URL + upload saved in SQLite): **{persistence['status']}** — "
                  f"`{persistence['evidencePath']}`", ""]
    (evidence_dir / "REPORT.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({"counts": counts, "persistence": persistence["status"],
                      "status": report["status"], "report": str(evidence_dir / "REPORT.md")}, indent=2))
    return 0 if report["status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
