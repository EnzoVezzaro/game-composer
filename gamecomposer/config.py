"""Validated, deterministic configuration resolution for v0.2 manifests.

This is an additive API; :func:`gamecomposer.core.load` retains its historical
behavior. v0.1 is intentionally rejected because its shape is superseded. The
``MIGRATIONS`` registry is the explicit hook for a future v0.3 migration.
"""
from __future__ import annotations

import copy
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Mapping

import yaml

from .core import ManifestError, load as load_manifest, order, preflight_url_sources

API_VERSION = "gamecomposer.dev/v0.2"
MIGRATIONS: dict[str, Callable[[dict[str, Any]], dict[str, Any]]] = {}


@dataclass(frozen=True)
class ResolvedConfig:
    """Immutable wrapper around a normalized manifest mapping."""

    api_version: str
    data: Mapping[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return copy.deepcopy(dict(self.data))

    def to_json(self) -> str:
        return json.dumps(self.data, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _sort_mappings(value: Any) -> Any:
    if isinstance(value, dict):
        return {key: _sort_mappings(value[key]) for key in sorted(value)}
    if isinstance(value, list):
        return [_sort_mappings(item) for item in value]
    return value


def _apply_defaults(value: Any, schema: Mapping[str, Any]) -> None:
    """Apply JSON Schema defaults recursively to a private document copy."""
    if not isinstance(value, dict):
        return
    properties = schema.get("properties", {})
    for key, definition in properties.items():
        if key not in value and "default" in definition:
            value[key] = copy.deepcopy(definition["default"])
        if key in value:
            _apply_defaults(value[key], definition)
    additional = schema.get("additionalProperties")
    if isinstance(additional, dict):
        for child in value.values():
            _apply_defaults(child, additional)


def resolve(document: Mapping[str, Any]) -> ResolvedConfig:
    """Validate and normalize a manifest mapping without running it."""
    if not isinstance(document, Mapping):
        raise ManifestError("manifest root must be a mapping")
    value = copy.deepcopy(dict(document))
    version = value.get("apiVersion")
    if version != API_VERSION:
        migrate = MIGRATIONS.get(str(version))
        if migrate is None:
            if version in ("gamecompose.dev/v0.1", "gamecomposer.dev/v0.1", "v0.1", 1):
                raise ManifestError("apiVersion v0.1 is superseded; migrate to gamecomposer.dev/v0.2 before loading")
            raise ManifestError(f"unsupported apiVersion {version!r}; supported version is {API_VERSION}")
        value = migrate(value)
        if not isinstance(value, dict) or value.get("apiVersion") != API_VERSION:
            raise ManifestError("migration hook must return a gamecomposer.dev/v0.2 manifest")
    # Defaults are intentionally limited to semantically empty optional fields.
    for service in value.get("services", {}).values() if isinstance(value.get("services"), dict) else ():
        service.setdefault("depends_on", [])
    # Reuse the canonical schema, path safety, URL checks and dependency checks.
    # Mapping validation is performed in-memory to avoid requiring paths to exist.
    # core.load is the compatibility boundary for on-disk manifests, so validate
    # against the schema here and leave file/path resolution to load().
    try:
        import jsonschema
        schema_path = Path(__file__).with_name("game-compose.schema.json")
        schema = json.loads(schema_path.read_text(encoding="utf-8"))
        _apply_defaults(value, schema)
        errors = sorted(jsonschema.Draft202012Validator(
            schema, format_checker=jsonschema.FormatChecker()
        ).iter_errors(value), key=lambda error: tuple(map(str, error.absolute_path)))
    except (OSError, json.JSONDecodeError) as exc:
        raise ManifestError(f"cannot load valid manifest schema: {exc}") from exc
    if errors:
        details = "; ".join(
            f"{'.'.join(map(str, err.absolute_path)) or '<root>'}: {err.message}" for err in errors
        )
        raise ManifestError(f"manifest validation failed: {details}")
    preflight_url_sources(value)
    order(value)
    return ResolvedConfig(API_VERSION, _sort_mappings(value))


def load(path: str | Path) -> ResolvedConfig:
    """Load YAML or JSON using core's established safety and file validation."""
    document = load_manifest(path)
    return resolve(document)
