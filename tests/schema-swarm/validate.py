"""Validate the committed Game Composer manifests against the v0.2 schema."""

import json
import pathlib
import sys

import yaml
from jsonschema import Draft202012Validator, FormatChecker


ROOT = pathlib.Path(__file__).resolve().parents[2]
SCHEMA = ROOT / "specs/game-compose.schema.json"
MANIFESTS = (
    "gamecomposer.yml",
    "examples/nes/gamecomposer.yml",
    "examples/snes/gamecomposer.yml",
)


def main() -> int:
    schema = json.loads(SCHEMA.read_text())
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    failed = False

    for relative_path in MANIFESTS:
        manifest = yaml.safe_load((ROOT / relative_path).read_text())
        errors = sorted(
            validator.iter_errors(manifest),
            key=lambda error: tuple(map(str, error.absolute_path)),
        )
        print(f"{relative_path}: {'FAIL' if errors else 'PASS'}")
        for error in errors:
            path = "/".join(map(str, error.absolute_path)) or "<root>"
            print(f"  {path}: {error.message}")
        failed |= bool(errors)

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
