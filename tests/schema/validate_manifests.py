#!/usr/bin/env python3
"""Validate specs/game-compose.schema.json against the shipped v0.2 manifests.

Scope: read-only verification. This module never edits a source file; it only
reads the canonical schema and the three shipped manifests. Dependencies are
the ones declared in pyproject.toml (PyYAML, jsonschema).

Run directly:

    python3 tests/schema/validate_manifests.py

Or with pytest (the test_* functions below are plain asserts):

    pytest -q tests/schema/validate_manifests.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator, SchemaError

REPO_ROOT = Path(__file__).resolve().parents[2]
SCHEMA_PATH = REPO_ROOT / "specs" / "game-compose.schema.json"
MANIFESTS = (
    ("examples/nes", REPO_ROOT / "examples" / "nes" / "gamecomposer.yml"),
    ("examples/snes", REPO_ROOT / "examples" / "snes" / "gamecomposer.yml"),
    ("root", REPO_ROOT / "gamecomposer.yml"),
)


def load_schema() -> dict:
    """Load the canonical schema and verify it is a valid 2020-12 schema."""
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(schema)  # raises SchemaError if malformed
    return schema


def load_manifest(path: Path) -> dict:
    """Parse a YAML manifest into a JSON-compatible document."""
    document = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(document, dict):
        raise ValueError("manifest root must be an object")
    return document


def format_errors(errors) -> list[str]:
    """Render validation errors as '<field path>: <message>' lines."""
    lines = []
    for error in sorted(errors, key=lambda e: tuple(map(str, e.absolute_path))):
        path = ".".join(map(str, error.absolute_path)) or "<root>"
        lines.append(f"  - {path}: {error.message}")
    return lines


def validate_all() -> list[tuple[str, bool, int]]:
    """Validate every manifest; print PASS/FAIL and any error details."""
    schema = load_schema()
    print(f"schema: {SCHEMA_PATH.relative_to(REPO_ROOT)} | check_schema: PASS")
    validator = Draft202012Validator(schema)
    results: list[tuple[str, bool, int]] = []
    for label, path in MANIFESTS:
        errors = list(validator.iter_errors(load_manifest(path)))
        rel = path.relative_to(REPO_ROOT)
        if errors:
            print(f"FAIL {label}: {rel} | errors: {len(errors)}")
            for line in format_errors(errors):
                print(line)
            results.append((label, False, len(errors)))
        else:
            print(f"PASS {label}: {rel} | errors: 0")
            results.append((label, True, 0))
    return results


def main() -> int:
    try:
        results = validate_all()
    except (OSError, json.JSONDecodeError, SchemaError, ValueError, yaml.YAMLError) as exc:
        print(f"ERROR: {type(exc).__name__}: {exc}")
        return 2
    failed = [label for label, ok, _ in results if not ok]
    passed = len(results) - len(failed)
    print(f"\nSUMMARY: {passed}/{len(results)} manifests passed")
    print("FAILED: " + (", ".join(failed) if failed else "none"))
    return 1 if failed else 0


# --- pytest entry points (also runnable without pytest installed) -----------

def test_schema_is_valid() -> None:
    load_schema()


def test_manifests_validate_against_schema() -> None:
    validator = Draft202012Validator(load_schema())
    for label, path in MANIFESTS:
        errors = list(validator.iter_errors(load_manifest(path)))
        assert not errors, f"{label}: " + "; ".join(format_errors(errors))


if __name__ == "__main__":
    sys.exit(main())
