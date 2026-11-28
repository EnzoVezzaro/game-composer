#!/usr/bin/env python3
"""Fetch and hash-verify the two pinned SNES assets from examples/snes/gamecomposer.yml.

Usage: fetch-assets.py <output-json> <download-dir>
No secrets or signed URLs are involved; only the pinned origin URLs are recorded.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "examples" / "snes" / "gamecomposer.yml"
text = MANIFEST.read_text(encoding="utf-8")


def pinned(section: str) -> dict[str, object]:
    block = text.split(f"\n    {section}:", 1)[1]
    source = block.split("\n      source:", 1)[1]
    url = re.search(r"url:\s*(\S+)", source).group(1)
    sha = re.search(r"sha256:\s*(\S+)", source).group(1)
    max_bytes = int(re.search(r"maxBytes:\s*(\d+)", source).group(1))
    return {"url": url, "sha256": sha, "maxBytes": max_bytes}


loader = pinned("emulator")
rom = pinned("game")

out_json = Path(sys.argv[1])
download_dir = Path(sys.argv[2])
download_dir.mkdir(parents=True, exist_ok=True)

report: dict[str, object] = {
    "fetchedAt": datetime.now(timezone.utc).isoformat(),
    "manifest": "examples/snes/gamecomposer.yml",
    "assets": {},
}
for name, spec, filename in (
    ("emulatorjs-loader-4.2.3", loader, "emulator.js"),
    ("pocket-bugs-rom", rom, "rom.sfc"),
):
    request = urllib.request.Request(spec["url"], headers={"User-Agent": "curl/8.7.1"})
    with urllib.request.urlopen(request, timeout=180) as response:
        data = response.read(spec["maxBytes"] + 1)
    digest = hashlib.sha256(data).hexdigest()
    (download_dir / filename).write_bytes(data)
    report["assets"][name] = {
        "url": spec["url"],
        "bytes": len(data),
        "maxBytes": spec["maxBytes"],
        "withinMaxBytes": len(data) <= spec["maxBytes"],
        "expectedSha256": spec["sha256"],
        "observedSha256": digest,
        "sha256Match": digest == spec["sha256"],
    }

report["allMatch"] = all(
    a["sha256Match"] and a["withinMaxBytes"] for a in report["assets"].values()
)
out_json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"allMatch": report["allMatch"], "assets": {
    k: {"bytes": v["bytes"], "sha256Match": v["sha256Match"]}
    for k, v in report["assets"].items()}}, indent=2))
if not report["allMatch"]:
    raise SystemExit("asset verification failed")
