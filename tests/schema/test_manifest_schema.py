"""Schema conformance and additive migration checks for the authoritative schema.

``specs/game-compose.schema.json`` is the single authoritative structural schema
(package copy is a symlink). Item 169 #5a records three owner decisions for this
step: the schema is authoritative; schema changes are additive and backward
compatible (a valid legacy manifest keeps resolving identically); and
unsupported or incompatible options fail at preflight with an actionable error.

This module proves those decisions with two fixtures derived from the real,
item-168-proven Kiri NES fixture ``templates/02-nes-local-homebrew`` (which is
read but never edited):

* *legacy* -- that manifest as shipped, with no additive ``project`` block;
* *new* -- the same manifest passed through :func:`gamecomposer.config.migrate`,
  which materializes only descriptive metadata.

It asserts both validate, that migration is non-mutating and metadata-only, that
both resolve byte-for-byte identically, and that invalid/incompatible fields
are rejected with field paths and fix hints. Nothing here starts a process; the
real Kiri NES session evidence is produced by the existing
``tests/e2e-desktop/run.cjs nes-sandbox`` harness and referenced in the report.
"""

from __future__ import annotations

import copy
import hashlib
import json
import sys
from pathlib import Path

import pytest
import yaml
from jsonschema import Draft202012Validator

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
from gamecomposer.core import ManifestError
SCHEMA_PATH = REPO_ROOT / "specs" / "game-compose.schema.json"
PACKAGE_SCHEMA = REPO_ROOT / "gamecomposer" / "game-compose.schema.json"
NES_TEMPLATE = REPO_ROOT / "templates" / "02-nes-local-homebrew" / "gamecomposer.yml"
MANIFESTS = [
    pytest.param(REPO_ROOT / "gamecomposer.yml", id="root"),
    pytest.param(REPO_ROOT / "examples" / "nes" / "gamecomposer.yml", id="nes-example"),
    pytest.param(REPO_ROOT / "examples" / "snes" / "gamecomposer.yml", id="snes-example"),
]


def _config_module():
    """Import the config resolver, exposing the repo root for the package."""
    if str(REPO_ROOT) not in sys.path:
        sys.path.insert(0, str(REPO_ROOT))
    from gamecomposer import config

    return config


@pytest.fixture(scope="module")
def schema() -> dict:
    document = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(document)
    return document


@pytest.fixture(scope="module")
def legacy_nes() -> dict:
    """The shipped, item-168-proven NES template manifest (read-only)."""
    document = yaml.safe_load(NES_TEMPLATE.read_text(encoding="utf-8"))
    assert isinstance(document, dict)
    return document


@pytest.fixture(scope="module")
def new_nes(legacy_nes) -> dict:
    """The migrated (new) manifest derived from the legacy NES fixture."""
    return _config_module().migrate(legacy_nes)


def _format_errors(errors) -> str:
    return "\n".join(
        f"{'.'.join(map(str, error.absolute_path)) or '<root>'}: {error.message}"
        for error in errors
    )


def _validate(schema, document) -> list:
    return sorted(
        Draft202012Validator(schema).iter_errors(document),
        key=lambda error: tuple(map(str, error.absolute_path)),
    )


def _sha256(document) -> str:
    return hashlib.sha256(
        json.dumps(document, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    ).hexdigest()


def _without_project(document) -> dict:
    value = copy.deepcopy(document)
    value.pop("project", None)
    return value


def _mutate(legacy_nes, fn) -> dict:
    bad = copy.deepcopy(legacy_nes)
    fn(bad)
    return bad


# --- existing conformance checks (retained) ---------------------------------

def test_schema_is_a_valid_draft_2020_12_schema(schema):
    assert schema["$schema"] == "https://json-schema.org/draft/2020-12/schema"


def test_authoritative_schema_is_the_package_schema():
    """The package resolver must read the same authoritative file in specs/."""
    assert PACKAGE_SCHEMA.is_symlink()
    assert PACKAGE_SCHEMA.resolve() == SCHEMA_PATH.resolve()


@pytest.mark.parametrize("manifest", MANIFESTS)
def test_manifest_parses_as_yaml_mapping(manifest):
    document = yaml.safe_load(manifest.read_text(encoding="utf-8"))
    assert isinstance(document, dict), (
        f"{manifest.relative_to(REPO_ROOT)}: root is not a mapping"
    )


@pytest.mark.parametrize("manifest", MANIFESTS)
def test_manifest_validates_against_canonical_schema(schema, manifest):
    document = yaml.safe_load(manifest.read_text(encoding="utf-8"))
    errors = _validate(schema, document)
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


# --- item 169 #5a: legacy + new manifests -----------------------------------

def test_legacy_nes_fixture_has_no_additive_block(legacy_nes):
    """The proven fixture is a genuine legacy manifest, not already migrated."""
    assert "project" not in legacy_nes
    assert legacy_nes["services"]["nes"]["outputs"]["video"] == "sandbox-stream"
    assert legacy_nes["services"]["nes"]["game"]["source"]["path"].startswith("./")


def test_legacy_and_new_manifests_validate(schema, legacy_nes, new_nes):
    assert "project" not in legacy_nes
    assert "project" in new_nes
    for label, document in (("legacy", legacy_nes), ("new", new_nes)):
        errors = _validate(schema, document)
        assert errors == [], f"{label} manifest failed schema validation:\n{_format_errors(errors)}"


def test_migration_is_non_mutating(legacy_nes):
    config = _config_module()
    original = copy.deepcopy(legacy_nes)
    migrated = config.migrate(legacy_nes)
    assert legacy_nes == original, "migrate() must not mutate its input"
    assert migrated is not legacy_nes


def test_migration_is_metadata_only(legacy_nes, new_nes):
    """Migration may add only the descriptive project block; runtime is untouched."""
    assert _without_project(new_nes) == legacy_nes
    assert new_nes["project"]["title"] == legacy_nes["name"]


def test_migrated_manifest_resolves_identically(legacy_nes, new_nes):
    """The decisive resolution check: legacy and migrated resolve byte-identically."""
    config = _config_module()
    resolved_legacy = config.resolve(legacy_nes)
    resolved_new = config.resolve(new_nes)
    assert resolved_legacy.to_json() == resolved_new.to_json(), (
        "migration changed the resolved configuration"
    )
    assert resolved_legacy.api_version == resolved_new.api_version == config.API_VERSION
    assert _sha256(resolved_legacy.data) == _sha256(resolved_new.data)


@pytest.mark.parametrize("manifest", MANIFESTS)
def test_shipped_manifests_keep_resolving_identically(manifest):
    """Backward compatibility: every shipped manifest survives additive migration."""
    config = _config_module()
    document = yaml.safe_load(manifest.read_text(encoding="utf-8"))
    assert config.resolve(document).to_json() == config.resolve(config.migrate(document)).to_json()


# --- invalid / incompatible options fail at preflight with actionable errors --

@pytest.mark.parametrize(
    "mutate, field",
    [
        (lambda d: d.update(surprise=True), "<root>"),
        (lambda d: d["services"]["nes"]["outputs"].update(video="web-stream"), "services.nes.outputs.video"),
        (lambda d: d["services"]["nes"]["network"].update(mode="allow"), "services.nes.network.mode"),
        (lambda d: d["services"]["nes"]["console"].update(generation="16-bit"), "services.nes.console"),
        (lambda d: d["services"]["nes"]["emulator"]["source"].update(sha256="deadbeef"), "services.nes.emulator.source.sha256"),
        (lambda d: d["services"]["nes"]["storage"].update(saves="../escape"), "services.nes.storage.saves"),
    ],
)
def test_invalid_fields_rejected_with_clear_error(legacy_nes, mutate, field):
    config = _config_module()
    bad = _mutate(legacy_nes, mutate)
    with pytest.raises(ManifestError) as exc:
        config.resolve(bad)
    message = str(exc.value)
    assert field in message, f"expected field path {field!r} in error: {message}"
    assert "Fix:" in message, f"expected actionable fix hint in error: {message}"


def test_superseded_option_gets_targeted_hint(legacy_nes):
    config = _config_module()
    bad = _mutate(legacy_nes, lambda d: d["services"]["nes"]["outputs"].update(video="web-stream"))
    with pytest.raises(ManifestError) as exc:
        config.resolve(bad)
    assert "web-stream" in str(exc.value)
    assert "not implemented" in str(exc.value)


def test_incompatible_options_rejected_at_preflight(legacy_nes):
    config = _config_module()
    bad = _mutate(
        legacy_nes,
        lambda d: d["services"]["nes"]["outputs"].update(video="none", audio="none"),
    )
    with pytest.raises(ManifestError) as exc:
        config.resolve(bad)
    message = str(exc.value)
    assert "services.nes.outputs.port" in message
    assert "incompatible" in message
    assert "remove 'port'" in message


@pytest.mark.parametrize("sink", ["browser-local", "sandbox-stream", "none"])
def test_supported_output_sinks_still_resolve(legacy_nes, sink):
    config = _config_module()
    document = _mutate(legacy_nes, lambda d: d["services"]["nes"]["outputs"].update(video=sink, audio=sink))
    if sink == "none":
        document["services"]["nes"]["outputs"].pop("port", None)
    assert config.resolve(document).api_version == config.API_VERSION
