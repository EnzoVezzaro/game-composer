"""Run installed-package workflows outside the checkout without starting Kiri.

Usage: <installed-venv>/bin/python -I tests/package/fresh_project_workflow.py <repo>
The checkout supplies fixtures only; imports must come from the installed wheel.
"""
from pathlib import Path
import json
import subprocess
import sys
import tempfile

import gamecomposer
from gamecomposer import template_sources
from gamecomposer.core import load
from gamecomposer.sandboxes import Sandboxes, SandboxError


def main():
    repo = Path(sys.argv[1]).resolve()
    installed = Path(gamecomposer.__file__).resolve()
    assert not installed.is_relative_to(repo), installed
    completed = []
    with tempfile.TemporaryDirectory(prefix="kitty-fresh-ü-") as directory:
        root = Path(directory)
        empty = root / "Empty folder"
        empty.mkdir()
        command = [sys.executable, "-I", "-m", "gamecomposer.cli"]
        result = subprocess.run(command + ["config"], cwd=empty, capture_output=True, text=True, timeout=30)
        assert result.returncode != 0 and "Traceback" not in result.stderr, result
        assert not list(empty.iterdir())
        boxes = Sandboxes(root=root / "New projects ü")
        for number, source in enumerate(sorted((repo / "templates").glob("*/gamecomposer.yml")), 1):
            name = f"Fresh project {number}"
            planned = template_sources.plan(boxes, {"path": str(source.parent)})
            assert planned["ok"], planned
            assert len(boxes.list()) == 2 * (number - 1), "preview created project data"
            created = template_sources.create(boxes, {"path": str(source.parent)}, name)
            manifest = Path(created["manifestPath"])
            result = subprocess.run(command + ["-f", str(manifest), "config"], cwd=empty,
                                    capture_output=True, text=True, timeout=30)
            assert result.returncode == 0, result.stderr
            assert json.loads(result.stdout)["name"] == created["slug"]
            before = manifest.read_bytes()
            assert not boxes.save_manifest(created["id"], "services: []")["saved"]
            assert manifest.read_bytes() == before
            assert boxes.save_manifest(created["id"], before.decode())["saved"]
            duplicate = boxes.duplicate(created["id"], f"Copy {number}")
            load(Path(duplicate["manifestPath"]))
            target = root / "Exports ü" / str(number) / "gamecomposer.yml"
            boxes.export_manifest(created["id"], str(target))
            load(target)
            try:
                template_sources.create(boxes, {"path": str(source.parent)}, name)
            except SandboxError:
                pass
            else:
                raise AssertionError("duplicate name accepted")
            completed.append(source.parent.name)
        assert len(completed) == 10, completed
        assert len(boxes.list()) == 20
        assert not list(boxes.projects_dir.glob(".staging-*"))
    print(json.dumps({"installedPackage": str(installed), "templates": completed,
                      "projectsCreated": 20, "exportsValidated": 10,
                      "emptyFolderUnchanged": True, "kiriStarted": False}, indent=2))


if __name__ == "__main__":
    main()
