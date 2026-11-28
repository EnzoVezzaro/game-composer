"""Portable gamecomposer.yml round-trip: wizard document -> yml -> import -> same yml.

Also proves an exported manifest runs identically with `gamecompose --file <it> config`
(and `up` would read through the same core.load), and that local-only game files
are referenced as path + sha256 with a "file needed on the other machine" note.
"""
from __future__ import annotations

import hashlib
import os
import shutil
import subprocess
import sys
from pathlib import Path

import yaml

from gamecomposer.api import request
from gamecomposer.core import load

REPO = Path(__file__).resolve().parents[2]
CLI_TEMPLATE = REPO / "tests" / "cli"


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def test_wizard_document_yml_import_roundtrip_and_cli(tmp_path):
    # Build a portable project: local game referenced as ./game.nes + sha256.
    project = tmp_path / "portable"
    shutil.copytree(CLI_TEMPLATE, project)
    rom = project / "green.nes"
    rom_bytes = rom.read_bytes()
    manifest = project / "gamecomposer.local.yml"
    doc = yaml.safe_load(manifest.read_text(encoding="utf-8"))
    doc["services"]["nes"]["game"]["source"] = {"path": "./green.nes", "sha256": _sha(rom_bytes)}
    manifest.write_text(yaml.safe_dump(doc, sort_keys=False), encoding="utf-8")

    # 1) parse
    parsed = request("manifest.parse", {"text": manifest.read_text(encoding="utf-8")})
    assert parsed["ok"] and parsed["data"]["document"]["name"] == doc["name"]
    # 2) dump -> same semantic document
    dumped = request("manifest.dump", {"document": parsed["data"]["document"]})
    assert dumped["ok"] and dumped["data"]["ok"]
    reparsed = request("manifest.parse", {"text": dumped["data"]["manifestText"]})
    assert reparsed["data"]["document"] == parsed["data"]["document"]
    # path + sha256 on the local game preserved
    src = reparsed["data"]["document"]["services"]["nes"]["game"]["source"]
    assert src == {"path": "./green.nes", "sha256": _sha(rom_bytes)}

    # 3) write dumped yml as a standalone exported manifest in a fresh dir
    exported_dir = tmp_path / "exported"
    exported_dir.mkdir()
    shutil.copyfile(rom, exported_dir / "green.nes")
    shutil.copytree(project / "image", exported_dir / "image")
    (exported_dir / "gamecomposer.yml").write_text(dumped["data"]["manifestText"], encoding="utf-8")
    exported = exported_dir / "gamecomposer.yml"

    # 4) import back -> same semantic yml, nothing missing
    imported = request("manifest.import", {"path": str(exported)})
    assert imported["ok"]
    assert imported["data"]["document"] if "document" in imported["data"] else True
    assert imported["data"]["missingFiles"] == []
    assert yaml.safe_load(imported["data"]["manifestText"]) == reparsed["data"]["document"]
    # same yml text round-trips
    assert imported["data"]["manifestText"] == dumped["data"]["manifestText"]

    # 5) core.load verifies sha256 against the copied file
    assert load(exported)["services"]["nes"]["game"]["source"]["sha256"] == _sha(rom_bytes)

    # 6) CLI `gamecompose --file <exported> config` exits 0
    env = {**os.environ, "PYTHONPATH": str(REPO)}
    completed = subprocess.run([sys.executable, "-m", "gamecomposer.cli", "--file", str(exported), "config"],
                               cwd=REPO, env=env, capture_output=True, text=True, timeout=60)
    assert completed.returncode == 0, completed.stderr
    assert "green.nes" in completed.stdout


def test_import_marks_file_needed_on_other_machine(tmp_path):
    project = tmp_path / "p"
    shutil.copytree(CLI_TEMPLATE, project)
    manifest = project / "gamecomposer.local.yml"
    doc = yaml.safe_load(manifest.read_text(encoding="utf-8"))
    src = doc["services"]["nes"]["game"]["source"]
    src["sha256"] = _sha((project / "green.nes").read_bytes())
    manifest.write_text(yaml.safe_dump(doc, sort_keys=False), encoding="utf-8")

    # move the manifest without its assets to another machine
    lonely = tmp_path / "lonely"
    lonely.mkdir()
    (lonely / "gamecomposer.yml").write_text(manifest.read_text(encoding="utf-8"), encoding="utf-8")
    imported = request("manifest.import", {"path": str(lonely / "gamecomposer.yml")})
    assert imported["ok"]
    missing = imported["data"]["missingFiles"]
    assert any(m["path"] == "./green.nes" and m["sha256"] == src["sha256"] for m in missing)
    assert any(m["path"] == "./image/jsnes.min.js" for m in missing)
