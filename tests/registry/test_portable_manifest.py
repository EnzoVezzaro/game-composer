import hashlib
from pathlib import Path
import yaml

from gamecomposer.api import request
from gamecomposer.core import ManifestError, _normalize_source


def test_optional_path_sha256_is_checked_at_load(tmp_path):
    payload = b"rom"
    (tmp_path / "rom.nes").write_bytes(payload)
    source = {"path": "./rom.nes", "sha256": hashlib.sha256(payload).hexdigest()}
    _normalize_source(source, tmp_path, "game.source")
    source["sha256"] = "0" * 64
    try:
        _normalize_source(source, tmp_path, "game.source")
    except ManifestError as exc:
        assert "does not match" in str(exc)
    else:
        raise AssertionError("mismatched local file digest was accepted")


def test_manifest_dump_import_round_trip(tmp_path):
    data = {"apiVersion": "gamecomposer.dev/v0.2", "name": "portable", "runtime": {"engine": "kiri"}, "services": {}}
    # Dump preserves the submitted object and import reports schema validation.
    dumped = request("manifest.dump", {"document": data})
    assert dumped["ok"]
    text = dumped["data"]["manifestText"]
    file = tmp_path / "gamecomposer.yml"
    file.write_text(text)
    imported = request("manifest.import", {"path": str(file)})
    assert imported["ok"]
    assert imported["data"]["manifestText"] == text
    assert imported["data"]["missingFiles"] == []


def test_path_source_schema_accepts_and_rejects_digest():
    from gamecomposer.core import schema_problems
    doc = yaml.safe_load(Path("tests/cli/gamecomposer.local.yml").read_text())
    doc["services"]["nes"]["game"]["source"] = {"path": "./game.nes", "sha256": "a" * 64}
    assert not any("source" in problem["path"] for problem in schema_problems(doc))
    doc["services"]["nes"]["game"]["source"]["sha256"] = "bad"
    assert schema_problems(doc)
