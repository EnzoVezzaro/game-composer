"""Fresh-directory regressions for portable projects and damaged local state."""
import json
import shutil
from pathlib import Path

import pytest
import yaml

from gamecomposer.api import request
from gamecomposer.core import load, iter_local_references
from gamecomposer.sandboxes import Sandboxes
from gamecomposer import template_sources

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def project(tmp_path):
    boxes = Sandboxes(root=tmp_path / "New projects ü")
    folder = boxes.projects_dir / "first"
    shutil.copytree(ROOT / "examples/sources/local", folder)
    (folder / "project.json").write_text(json.dumps({"name": "First", "slug": "first"}))
    return boxes, folder


def test_export_all_local_sources_to_empty_folder(project, tmp_path):
    boxes, folder = project
    target = tmp_path / "Export ü space" / "gamecomposer.yml"
    boxes.export_manifest("first", str(target))
    # Removing the source exposes references accidentally left behind.
    shutil.rmtree(folder)
    loaded = load(target)
    assert loaded["services"]["nes"]["controls"]["profile"]["path"] == "./controller/nes-pad.json"
    assert (target.parent / "extras/README.txt").is_file()
    assert (target.parent / "template").is_dir()


def test_import_checks_all_source_kinds_and_build_context(project, tmp_path):
    _, folder = project
    lonely = tmp_path / "gamecomposer.yml"
    shutil.copyfile(folder / "gamecomposer.yml", lonely)
    result = request("manifest.import", {"path": str(lonely)})
    assert result["ok"]
    missing = {item["path"] for item in result["data"]["missingFiles"]}
    assert {"./controller/nes-pad.json", "./extras/README.txt", "./template", "./image"} <= missing


def test_import_resolves_absolute_sources_without_truncating_them(project):
    _, folder = project
    manifest = folder / "gamecomposer.yml"
    document = yaml.safe_load(manifest.read_text())
    source = document["services"]["nes"]["game"]["source"]
    source["path"] = str(folder / "games/green.nes")
    manifest.write_text(yaml.safe_dump(document))
    result = request("manifest.import", {"path": str(manifest)})
    assert result["ok"] and result["data"]["missingFiles"] == []


@pytest.mark.parametrize("metadata", ["null", "[]", '"text"', "12", '{"name": []}', "\ufffd"])
def test_one_corrupt_project_does_not_break_listing_or_creation(project, metadata):
    boxes, _ = project
    corrupt = boxes.projects_dir / "broken"
    corrupt.mkdir()
    (corrupt / "project.json").write_text(metadata)
    listed = boxes.list()
    assert {p["id"] for p in listed} == {"first", "broken"}
    assert next(p for p in listed if p["id"] == "broken").get("error")
    assert boxes.check_name("Second")["ok"]


def test_failed_duplicate_removes_partial_project(project, monkeypatch):
    boxes, _ = project
    original_copy = shutil.copytree

    def partial_copy(src, dst, *args, **kwargs):
        Path(dst).mkdir(exist_ok=True)
        (Path(dst) / "partial").write_text("incomplete")
        raise OSError("simulated full disk")

    monkeypatch.setattr(shutil, "copytree", partial_copy)
    with pytest.raises(OSError, match="full disk"):
        boxes.duplicate("first", "Second")
    monkeypatch.setattr(shutil, "copytree", original_copy)
    assert boxes.check_name("Second")["ok"]
    assert not list(boxes.projects_dir.glob(".staging-*"))


def test_export_rejects_invalid_source_paths_before_writing(project, tmp_path):
    boxes, folder = project
    manifest = folder / "gamecomposer.yml"
    document = yaml.safe_load(manifest.read_text())
    document["services"]["nes"]["game"]["source"] = {"path": "./../outside.nes"}
    manifest.write_text(yaml.safe_dump(document))
    target = tmp_path / "export" / "gamecomposer.yml"
    with pytest.raises(ValueError):
        boxes.export_manifest("first", str(target))
    assert not target.exists()


def test_export_absolute_sources_survives_removing_original(project, tmp_path):
    boxes, folder = project
    manifest = folder / "gamecomposer.yml"
    document = yaml.safe_load(manifest.read_text())
    for _, holder, key, _ in iter_local_references(document):
        holder[key] = str(folder / holder[key][2:])
    manifest.write_text(yaml.safe_dump(document))
    target = tmp_path / "absolute export" / "gamecomposer.yml"
    boxes.export_manifest("first", str(target))
    shutil.rmtree(folder)
    loaded = load(target)
    assert all(holder[key].startswith("./") for _, holder, key, _ in iter_local_references(loaded))


def test_export_rejects_destination_symlink_escape(project, tmp_path):
    boxes, _ = project
    target = tmp_path / "export" / "gamecomposer.yml"
    target.parent.mkdir()
    outside = tmp_path / "outside"
    outside.mkdir()
    (target.parent / "controller").symlink_to(outside, target_is_directory=True)
    with pytest.raises(ValueError, match="escapes destination"):
        boxes.export_manifest("first", str(target))
    assert list(outside.iterdir()) == []
    assert not target.exists()


def test_export_into_source_build_context_is_rejected(project):
    boxes, folder = project
    with pytest.raises(ValueError, match="outside its source"):
        boxes.export_manifest("first", str(folder / "image/export/gamecomposer.yml"))
    assert not (folder / "image/export").exists()


def test_export_to_same_manifest_is_a_noop(project):
    boxes, folder = project
    manifest = folder / "gamecomposer.yml"
    original = manifest.read_bytes()
    result = boxes.export_manifest("first", str(manifest))
    assert result["copiedFiles"] == []
    assert manifest.read_bytes() == original


def test_export_rejects_nested_destination_symlink_before_copying(project, tmp_path):
    boxes, folder = project
    target = tmp_path / "export" / "gamecomposer.yml"
    (target.parent / "image").mkdir(parents=True)
    outside = tmp_path / "outside-Dockerfile"
    outside.write_text("untouched")
    (target.parent / "image/Dockerfile").symlink_to(outside)
    with pytest.raises(ValueError, match="escapes destination"):
        boxes.export_manifest("first", str(target))
    assert outside.read_text() == "untouched"
    assert not target.exists()


def test_local_template_preserves_required_empty_directories(project, tmp_path):
    _, folder = project
    manifest = folder / "gamecomposer.yml"
    document = yaml.safe_load(manifest.read_text())
    (folder / "empty-assets").mkdir()
    document["services"]["nes"]["storage"]["mounts"][0]["source"] = {"path": "./empty-assets"}
    manifest.write_text(yaml.safe_dump(document))
    boxes = Sandboxes(root=tmp_path / "fresh data")
    assert template_sources.plan(boxes, {"path": str(folder)})["ok"]
    created = template_sources.create(boxes, {"path": str(folder)}, "Empty directory project")
    assert (Path(created["path"]) / "empty-assets").is_dir()
    load(Path(created["manifestPath"]))


def test_local_template_preflight_reports_missing_build_context(project):
    boxes, folder = project
    manifest = folder / "gamecomposer.yml"
    document = yaml.safe_load(manifest.read_text())
    document["services"]["nes"]["environment"]["build"] = "./missing-image"
    manifest.write_text(yaml.safe_dump(document))

    planned = template_sources.plan(boxes, {"path": str(folder)})

    assert not planned["ok"]
    assert {item["path"] for item in planned["missingFiles"]} == {"./missing-image"}
    with pytest.raises(ValueError, match="template needs files"):
        template_sources.create(boxes, {"path": str(folder)}, "Missing build context")
    assert {item["id"] for item in boxes.list()} == {"first"}
