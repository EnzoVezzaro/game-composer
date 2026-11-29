"""Render the final per-entry report into docs/REGISTRY-EXPANSION.md.

Combines the staged catalog (license, SHA-256) with the per-entry evidence JSON
written by e2e.py.  Run after the E2E sessions have finished.
"""
from __future__ import annotations

import json
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DOC = REPO / "docs" / "REGISTRY-EXPANSION.md"
EVIDENCE = Path(__file__).resolve().parent / "evidence"
MARKER = "## 8. Final per-entry report"

spec = json.loads((REPO / "registry-staging" / "catalog-spec.json").read_text())


def evidence_for(kind: str, identifier: str) -> dict:
    path = EVIDENCE / f"{kind}-{identifier}.json"
    if not path.is_file():
        return {"status": "BLOCKED", "error": "no evidence file"}
    return json.loads(path.read_text())


def rows():
    lines = [MARKER, "",
             "Every row below has a real Kiri session behind it. PASS requires: container up, "
             "player HTTP 200, emulator started, canvas frame captured, input delivered to the "
             "core, and a distinct after-frame. No static check is counted.", ""]
    counts = {kind: sum(1 for e in spec[key] if evidence_for(kind, e["id"]).get("status") == "PASS")
              for kind, key in (("console", "consoles"), ("game", "games"), ("controller", "controllers"))}
    lines.append(f"PASS counts: **{counts['console']}/{len(spec['consoles'])} consoles, "
                 f"{counts['game']}/{len(spec['games'])} games, "
                 f"{counts['controller']}/{len(spec['controllers'])} controllers**.")
    lines += ["", "| kind | id | license | SHA-256 (ROM) | status | evidence |", "|---|---|---|---|---|---|"]
    for kind, key, license_key in (("console", "consoles", "license"),
                                    ("game", "games", "license"),
                                    ("controller", "controllers", "license")):
        for entry in spec[key]:
            ident = entry["id"]
            ev = evidence_for(kind, ident)
            sha = entry.get("sha256", "—") if kind == "game" else "—"
            status = ev.get("status", "BLOCKED")
            lines.append(f"| {kind} | `{ident}` | {entry.get(license_key, '—')} | `{sha}` | "
                         f"{status} | `{ev.get('evidencePath', f'tests/registry-expansion/evidence/{kind}-{ident}.json')}` |")
    return lines


def main() -> None:
    text = DOC.read_text(encoding="utf-8")
    body = "\n".join(rows()) + "\n"
    if MARKER in text:
        text = text.split(MARKER)[0].rstrip() + "\n\n" + body
    else:
        text = text.rstrip() + "\n\n" + body
    DOC.write_text(text, encoding="utf-8")
    print(f"wrote {DOC}")


if __name__ == "__main__":
    main()
