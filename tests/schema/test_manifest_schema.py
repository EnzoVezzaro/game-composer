"""Schema conformance checks for the manifests shipped in this repository.

The canonical JSON Schema in ``specs/`` is validated directly against the root
manifest and both example manifests. The final test confirms the project's own
loader agrees with the schema for the same files. Nothing here starts a
process or changes a source file.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest
import yaml
from jsonschema import Draft202012Validator

REPO_ROOT = Path(__file__).resolve().parents[2]
SCHEMA_PATH = REPO_ROOT / "specs" / "game-compose.schema.json"
MANIFESTS = [
    pytest.param(REPO_ROOT / "gamecomposer.yml", id="root"),
    pytest.param(REPO_ROOT / "examples" / "nes" / "gamecomposer.yml", id="nes-example"),
    pytest.param(REPO_ROOT / "examples" / "snes" / "gamecomposer.yml", id="snes-example"),
]


@pytest.fixture(scope="module")
def schema() -> dict:
    document = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(document)
    return document


def _format_errors(errors) -> str:
    return "\n".join(
        f"{'.'.join(map(str, error.absolute_path)) or '<root>'}: {error.message}"
        for error in errors
    )


def test_schema_is_a_valid_draft_2020_12_schema(schema):
    assert schema["$schema"] == "https://json-schema.org/draft/2020-12/schema"


@pytest.mark.parametrize("manifest", MANIFESTS)
def test_manifest_parses_as_yaml_mapping(manifest):
    document = yaml.safe_load(manifest.read_text(encoding="utf-8"))
    assert isinstance(document, dict), (
        f"{manifest.relative_to(REPO_ROOT)}: root is not a mapping"
    )


@pytest.mark.parametrize("manifest", MANIFESTS)
def test_manifest_validates_against_canonical_schema(schema, manifest):
    document = yaml.safe_load(manifest.read_text(encoding="utf-8"))
    errors = sorted(
        Draft202012Validator(schema).iter_errors(document),
        key=lambda error: tuple(map(str, error.absolute_path)),
    )
    assert errors == [], (
        f"{manifest.relative_to(REPO_ROOT)} failed schema validation:\n"
        f"{_format_errors(errors)}"
    )


@pytest.mark.parametrize("manifest", MANIFESTS)
def test_project_loader_accepts_manifest(manifest):
    if str(REPO_ROOT) not in sys.path:
        sys.path.insert(0, str(REPO_ROOT))
    from gamecomposer.core import load

    document = load(manifest)
    assert document["services"]
