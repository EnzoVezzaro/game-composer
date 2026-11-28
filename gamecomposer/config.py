"""Validated, deterministic configuration resolution for v0.2 manifests.

This is an additive API; :func:`gamecomposer.core.load` retains its historical
behavior. v0.1 is intentionally rejected because its shape is superseded; use
:func:`migrate` to convert such a manifest explicitly before loading. The
``MIGRATIONS`` registry stays the explicit hook for a future v0.3 migration.

Item 169 #5a records the owner decision that ``specs/game-compose.schema.json``
is the authoritative schema and that schema changes are additive and backward
compatible: a valid legacy manifest keeps resolving identically, unsupported or
incompatible options fail at preflight with an actionable error, and a migrated
manifest resolves to exactly the same runtime configuration as its input.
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

# Deterministic values for the additive ``project`` metadata block. These are
# descriptive only: no runtime component consumes them, so materializing them
# cannot change how a manifest runs. ``title`` is derived from the stable
# ``name`` so the migrated manifest carries meaningful provenance.
PROJECT_DEFAULTS: dict[str, str] = {
    "title": "",
    "description": "",
    "author": "",
    "version": "",
    "license": "",
}

# Options that were proposed by the superseded v0.1 draft and are still likely
# to appear in legacy manifests. The strict schema rejects them; these hints
# turn the generic additionalProperties/enum error into a concrete fix.
LEGACY_OPTION_HINTS: dict[str, str] = {
    "web-stream": "output 'web-stream' is not implemented; use 'browser-local', 'sandbox-stream' or 'none'",
    "local": "output 'local' is superseded; use 'browser-local', 'sandbox-stream' or 'none'",
    "allow": "network.mode 'allow' is superseded; use 'none' or 'bridge'",
    "generation": "console.generation is superseded; use console.model",
    "systemAssets": "console.systemAssets is superseded; provide assets via emulator/game sources",
    "assets": "game.assets is superseded; use game.source (path or https url plus sha256)",
    "license": "game.license is descriptive-only metadata; use project.license",
    "docker": "runtime.engine 'docker' is unsupported; only 'kiri' is implemented",
}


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


def migrate(document: Mapping[str, Any]) -> dict[str, Any]:
    """Upgrade a legacy manifest to the additive authoritative v0.2 shape.

    The transform is deliberately metadata-only: it materializes the optional
    ``project`` block with deterministic defaults (using the stable ``name`` as
    ``title``). No runtime field — services, sources, outputs, resources,
    lifecycle or dependencies — is added, removed or rewritten, so a migrated
    manifest resolves to exactly the same runtime configuration as its input.
    The input mapping is never mutated.
    """
    if not isinstance(document, Mapping):
        raise ManifestError("manifest root must be a mapping")
    value = copy.deepcopy(dict(document))
    project = value.get("project")
    if not isinstance(project, dict):
        project = {}
    for key, default in PROJECT_DEFAULTS.items():
        project.setdefault(key, default)
    if not project["title"] and isinstance(value.get("name"), str):
        project["title"] = value["name"]
    value["project"] = project
    return value


def _preflight_compatibility(value: Mapping[str, Any]) -> None:
    """Reject option combinations the schema cannot express, with a fix hint."""
    problems: list[str] = []
    services = value.get("services")
    if isinstance(services, dict):
        for name, service in services.items():
            if not isinstance(service, dict):
                continue
            outputs = service.get("outputs")
            if not isinstance(outputs, dict):
                continue
            if "port" in outputs and outputs.get("video") == "none" and outputs.get("audio") == "none":
                problems.append(
                    f"services.{name}.outputs.port is incompatible with video='none' and audio='none'; "
                    "remove 'port' or set video/audio to 'browser-local' or 'sandbox-stream'"
                )
    if problems:
        raise ManifestError(
            "manifest preflight rejected incompatible options: " + "; ".join(problems)
            + ". Fix: correct the reported fields before any runtime work; unsupported or "
            "incompatible options are never silently ignored"
        )


def _error_lines(error) -> list[str]:
    """Flatten a jsonschema error (and its oneOf/anyOf context) into field lines."""
    path = ".".join(map(str, error.absolute_path)) or "<root>"
    lines = [f"{path}: {error.message}"]
    for child in error.context or ():
        lines.extend(_error_lines(child))
    return lines


def _actionable_error(details: str, errors: list) -> str:
    """Enrich schema failures with a concrete fix hint where one is known."""
    for error in errors:
        instance = error.instance
        path = ".".join(map(str, error.absolute_path))
        hint = None
        if isinstance(instance, str) and instance in LEGACY_OPTION_HINTS:
            hint = LEGACY_OPTION_HINTS[instance]
        else:
            hint = next(
                (text for token, text in LEGACY_OPTION_HINTS.items()
                 if token in path.split(".") or f"'{token}'" in str(error.message)),
                None,
            )
        if hint:
            return (
                f"manifest validation failed (authoritative schema specs/game-compose.schema.json): "
                f"{details}. Fix: {hint}"
            )
    return (
        f"manifest validation failed (authoritative schema specs/game-compose.schema.json): "
        f"{details}. Fix: correct the reported fields to the supported v0.2 options; "
        "unsupported or incompatible options are rejected before any runtime work"
    )


def resolve(document: Mapping[str, Any]) -> ResolvedConfig:
    """Validate and normalize a manifest mapping without running it."""
    if not isinstance(document, Mapping):
        raise ManifestError("manifest root must be a mapping")
    value = copy.deepcopy(dict(document))
    version = value.get("apiVersion")
    if version != API_VERSION:
        migration_hook = MIGRATIONS.get(str(version))
        if migration_hook is None:
            if version in ("gamecompose.dev/v0.1", "gamecomposer.dev/v0.1", "v0.1", 1):
                raise ManifestError("apiVersion v0.1 is superseded; migrate to gamecomposer.dev/v0.2 before loading")
            raise ManifestError(f"unsupported apiVersion {version!r}; supported version is {API_VERSION}")
        value = migration_hook(value)
        if not isinstance(value, dict) or value.get("apiVersion") != API_VERSION:
            raise ManifestError("migration hook must return a gamecomposer.dev/v0.2 manifest")
    # Additive metadata migration, applied uniformly to legacy and new manifests
    # so both resolve to byte-identical documents (metadata only, no runtime change).
    value = migrate(value)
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
        lines = [line for err in errors for line in _error_lines(err)]
        details = "; ".join(lines)
        raise ManifestError(_actionable_error(details, errors))
    _preflight_compatibility(value)
    preflight_url_sources(value)
    order(value)
    return ResolvedConfig(API_VERSION, _sort_mappings(value))


def load(path: str | Path) -> ResolvedConfig:
    """Load YAML or JSON using core's established safety and file validation."""
    document = load_manifest(path)
    return resolve(document)
