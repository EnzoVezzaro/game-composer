"""Manifest loading and deterministic service ordering for Game Compose v0.1."""
from __future__ import annotations

import json
import hashlib
import re
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlparse
from typing import Iterable, Iterator


class ManifestError(ValueError):
    """The manifest is malformed, unsafe, or inconsistent."""

class UrlSourcePreflightError(ManifestError):
    """A URL source lacks a reachable, well-formed integrity declaration."""


_SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")
_MIN_MAX_BYTES = 1
_MAX_MAX_BYTES = 8 * 1024**3
_FIX_HINT = (
    "declare both 'sha256' (exactly 64 hex characters) and 'maxBytes' "
    f"(integer {_MIN_MAX_BYTES}..{_MAX_MAX_BYTES}) directly on the URL source "
    "object before any download or runtime work"
)
_COMPONENTS = ("emulator", "game")


def _service_sources(name: str, service: dict) -> Iterator[tuple[str, dict]]:
    """Every file source one service declares, with its manifest path."""
    for component in _COMPONENTS:
        holder = service.get(component)
        if isinstance(holder, dict) and isinstance(holder.get("source"), dict):
            yield f"services.{name}.{component}.source", holder["source"]
    controls = service.get("controls")
    if isinstance(controls, dict) and isinstance(controls.get("profile"), dict):
        yield f"services.{name}.controls.profile", controls["profile"]
    storage = service.get("storage")
    mounts = storage.get("mounts") if isinstance(storage, dict) else None
    if isinstance(mounts, list):
        for index, mount in enumerate(mounts):
            if isinstance(mount, dict) and isinstance(mount.get("source"), dict):
                yield f"services.{name}.storage.mounts[{index}].source", mount["source"]


def iter_sources(document: dict) -> Iterator[tuple[str, dict]]:
    """Yield ``(manifest_path, source)`` for every path or URL source.

    Covers emulator, game, controller profile and mount sources of each
    service, plus the top-level ``template`` when it is a path or a URL.
    """
    if not isinstance(document, dict):
        return
    services = document.get("services")
    if isinstance(services, dict):
        for name, service in services.items():
            if isinstance(service, dict):
                yield from _service_sources(name, service)
    for component in _COMPONENTS:
        holder = document.get(component)
        if isinstance(holder, dict) and isinstance(holder.get("source"), dict):
            yield f"{component}.source", holder["source"]
    template = document.get("template")
    if isinstance(template, dict) and ("url" in template or "path" in template):
        yield "template", template


def iter_url_sources(document: dict) -> Iterator[tuple[str, dict]]:
    """Yield ``(manifest_path, source)`` for every reachable URL source."""
    for label, source in iter_sources(document):
        if "url" in source:
            yield label, source


def iter_local_references(document: dict):
    """Local inputs, excluding writable runtime state; yields label, holder, key, directory."""
    for label, source in iter_sources(document):
        if "path" in source:
            directory = True if label == "template" else (False if label.endswith("controls.profile") else None)
            yield label, source, "path", directory
    for name, service in document.get("services", {}).items():
        environment = service.get("environment", {})
        if "build" in environment:
            yield f"services.{name}.environment.build", environment, "build", True


def url_problem(url) -> str | None:
    """Why ``url`` is not an acceptable pinned source URL, or None."""
    if not isinstance(url, str) or not url:
        return "'url' must be a non-empty string"
    parsed = urlparse(url)
    if parsed.scheme != "https":
        scheme = parsed.scheme or "none"
        return ("must be an HTTPS URL without embedded credentials "
                f"(scheme {scheme!r} is not allowed; file://, http:// and other schemes are rejected)")
    if not parsed.hostname:
        return "must be an HTTPS URL without embedded credentials (no host)"
    if parsed.username is not None or parsed.password is not None:
        return "must be an HTTPS URL without embedded credentials (remove user:password@)"
    return None


def _problem(path: str, detail: str) -> str:
    return f"{path}: {detail}"


def preflight_url_sources(document: dict) -> None:
    """Reject URL sources lacking a reachable, bounded integrity declaration.

    Pure and side-effect-free: reads only the in-memory document, performs no
    I/O, and either returns or raises :class:`UrlSourcePreflightError`.
    """
    if not isinstance(document, dict):
        raise ManifestError("manifest root must be a mapping")
    problems: list[str] = []
    for path, source in iter_url_sources(document):
        problem = url_problem(source.get("url"))
        if problem:
            problems.append(_problem(path, "'url' " + problem))
        digest = source.get("sha256")
        if not isinstance(digest, str) or not _SHA256_RE.fullmatch(digest):
            problems.append(_problem(path + ".sha256", "missing or malformed (expected exactly 64 hex characters)"))
        max_bytes = source.get("maxBytes")
        if isinstance(max_bytes, bool) or not isinstance(max_bytes, int):
            problems.append(_problem(path + ".maxBytes", "missing or not an integer"))
        elif not _MIN_MAX_BYTES <= max_bytes <= _MAX_MAX_BYTES:
            problems.append(_problem(path + ".maxBytes", f"out of range (expected {_MIN_MAX_BYTES}..{_MAX_MAX_BYTES})"))
    if problems:
        raise UrlSourcePreflightError(
            "manifest URL source preflight failed; no network or runtime work was "
            "started. " + "; ".join(problems) + ". Fix: " + _FIX_HINT
        )


def preflight_path_sources(document: dict, root: str | Path) -> None:
    """Verify ``sha256`` on every local path source under ``root``.

    Hashes the file on disk and raises :class:`ManifestError` on a mismatch or
    a missing file, so ``load``/``up`` reject a tampered local game before any
    network or runtime work. Path sources without ``sha256`` are allowed.
    """
    if not isinstance(document, dict):
        raise ManifestError("manifest root must be a mapping")
    root_path = Path(root).expanduser().resolve()
    problems: list[str] = []
    for label, source in _iter_path_sources(document):
        digest = source.get("sha256")
        if not digest:
            continue
        if not isinstance(digest, str) or not _SHA256_RE.fullmatch(digest):
            problems.append(_problem(label + ".sha256", "expected exactly 64 hex characters"))
            continue
        value = source.get("path")
        if not isinstance(value, str) or not (value.startswith("./") or value.startswith("/")):
            problems.append(_problem(label + ".path", "'path' must be a './' project-relative or an absolute path"))
            continue
        target = Path(value) if value.startswith("/") else root_path / value[2:]
        if not target.is_file():
            problems.append(_problem(label + ".path", f"local file is missing: {value!r}"))
            continue
        actual = hashlib.sha256(target.read_bytes()).hexdigest()
        if actual.lower() != digest.lower():
            problems.append(_problem(label + ".sha256", "sha256 does not match the local file"))
    if problems:
        raise ManifestError("manifest path source preflight failed: " + "; ".join(problems))


def _iter_path_sources(document: dict) -> Iterator[tuple[str, dict]]:
    """Yield ``(manifest_path, source)`` for every local path source."""
    for label, source in iter_sources(document):
        if "path" in source and label != "template":
            yield label, source


def preflight(document: dict, root: str | Path | None = None) -> None:
    """Run URL-source preflight and, when ``root`` is given, local sha256 checks."""
    preflight_url_sources(document)
    if root is not None:
        preflight_path_sources(document, root)


def _yaml_load(text: str):
    try:
        import yaml
    except ImportError as exc:
        raise ManifestError("PyYAML is required to load YAML manifests") from exc

    class Loader(yaml.SafeLoader):
        pass

    def mapping(loader, node, deep=False):
        result = {}
        for key_node, value_node in node.value:
            key = loader.construct_object(key_node, deep=deep)
            if key in result:
                raise ManifestError(f"duplicate YAML key: {key!r}")
            result[key] = loader.construct_object(value_node, deep=deep)
        return result

    Loader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, mapping)
    try:
        return yaml.load(text, Loader=Loader)
    except ManifestError:
        raise
    except yaml.YAMLError as exc:
        raise ManifestError(f"invalid YAML: {exc}") from exc


def _check_exists(resolved: Path, value: str, label: str, directory: bool | None) -> None:
    if not resolved.exists():
        raise ManifestError(f"{label} does not exist: {value!r} (resolved to {resolved})")
    if directory is True and not resolved.is_dir():
        raise ManifestError(f"{label} is missing or is not a directory: {value!r} (resolved to {resolved})")
    if directory is False and not resolved.is_file():
        raise ManifestError(f"{label} is missing or is not a file: {value!r} (resolved to {resolved})")


def _resolve_project_path(root: Path, value: str, label: str, *, must_exist: bool, directory: bool | None = False,
                          allow_absolute: bool = False) -> str:
    """Validate a './' path (or, when allowed, an absolute one); return it normalized.

    A './' path is resolved against ``root`` (the manifest folder) and must
    stay inside it, symlinks included. An absolute path may point anywhere on
    this machine but must not contain '.' or '..' segments.
    """
    if not isinstance(value, str) or "\0" in value:
        raise ManifestError(f"{label} must be a path string")
    if allow_absolute and value.startswith("/"):
        absolute = PurePosixPath(value)
        if any(part in {".", ".."} for part in value.split("/")[1:]) or value.endswith("/") and value != "/":
            raise ManifestError(f"{label} contains an unsafe path: {value!r}")
        if must_exist:
            _check_exists(Path(value), value, label, directory)
        return absolute.as_posix()
    if not value.startswith("./"):
        expected = "'./' (project-relative) or '/' (absolute)" if allow_absolute else "'./'"
        raise ManifestError(f"{label} must start with {expected}: {value!r}")
    relative = PurePosixPath(value[2:])
    if relative.is_absolute() or any(part in {"", ".", ".."} for part in relative.parts):
        raise ManifestError(f"{label} contains an unsafe path: {value!r}")
    root = root.resolve()
    resolved = (root / Path(*relative.parts)).resolve(strict=False)
    try:
        resolved.relative_to(root)
    except ValueError as exc:
        raise ManifestError(f"{label} escapes the manifest directory: {value!r}") from exc
    if must_exist:
        _check_exists(resolved, value, label, directory)
    return "./" + relative.as_posix()


def resolve_local_path(root: Path, value: str) -> Path:
    """Absolute host path of an already-validated './' or absolute path."""
    return Path(value) if value.startswith("/") else Path(root).resolve() / value[2:]


def _normalize_source(source: dict, root: Path, label: str, *, directory: bool | None = None) -> None:
    if "path" in source:
        source["path"] = _resolve_project_path(
            root, source["path"], f"{label}.path", must_exist=True,
            directory=directory, allow_absolute=True,
        )
        if source.get("sha256"):
            target = resolve_local_path(root, source["path"])
            if not target.is_file():
                raise ManifestError(f"{label}.sha256 pins a file, but {source['path']!r} is not a file")
            try:
                actual = file_sha256(target)
            except OSError as exc:
                raise ManifestError(f"{label}.path cannot be read for sha256 verification: {exc}") from exc
            if actual.lower() != source["sha256"].lower():
                raise ManifestError(
                    f"{label}.sha256 does not match the local file {source['path']!r}: "
                    f"expected {source['sha256'].lower()}, got {actual}")
        return
    problem = url_problem(source.get("url"))
    if problem:
        raise ManifestError(f"{label}.url {problem}")
    if not source.get("sha256"):
        raise ManifestError(f"{label}.sha256 is required for URL sources")


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _normalize_paths(document: dict, root: Path) -> None:
    for name, service in document["services"].items():
        if "source" in service["emulator"]:
            _normalize_source(service["emulator"]["source"], root, f"services.{name}.emulator.source")
        if "source" in service["game"]:
            _normalize_source(service["game"]["source"], root, f"services.{name}.game.source")
        profile = service["controls"].get("profile")
        if isinstance(profile, dict):
            _normalize_source(profile, root, f"services.{name}.controls.profile", directory=False)
        if service["environment"].get("build"):
            build_path = service["environment"]["build"]
            service["environment"]["build"] = _resolve_project_path(
                root, build_path, f"services.{name}.environment.build", must_exist=True, directory=True,
                allow_absolute=True,
            )
        for field in ("saves", "writable"):
            service["storage"][field] = _resolve_project_path(
                root, service["storage"][field], f"services.{name}.storage.{field}", must_exist=False
            )
        for index, mount in enumerate(service["storage"].get("mounts") or []):
            _normalize_source(mount["source"], root, f"services.{name}.storage.mounts[{index}].source")
    template = document.get("template")
    if isinstance(template, dict) and "path" in template:
        template["path"] = _resolve_project_path(
            root, template["path"], "template.path", must_exist=True, directory=True, allow_absolute=True)
    elif isinstance(template, dict) and "url" in template:
        _normalize_source(template, root, "template")


def resolved_sources(document: dict, root: Path) -> dict:
    """Where every source of a loaded manifest resolves on this machine.

    ``{label: {"form": "path", "path": <absolute>}}`` for local sources and
    ``{label: {"form": "url", "url", "sha256", "cache": <absolute>}}`` for URL
    sources (the content-addressed file ``kitty up`` downloads and verifies).
    Runtime images are listed as ``{"form": "image", "image", "digest"}`` and
    local build contexts as ``{"form": "path", "path"}``. Reads nothing.
    """
    root = Path(root).resolve()
    cache = root / ".gamecomposer" / "cache"
    result: dict[str, dict] = {}
    for label, source in iter_sources(document):
        if "path" in source:
            result[label] = {"form": "path", "path": str(resolve_local_path(root, source["path"]))}
        else:
            name = PurePosixPath(unquote(urlparse(source["url"]).path)).name or "asset"
            result[label] = {"form": "url", "url": source["url"], "sha256": source["sha256"].lower(),
                             "cache": str(cache / source["sha256"].lower() / name)}
    for name, service in (document.get("services") or {}).items():
        environment = service.get("environment") or {}
        if environment.get("build"):
            result[f"services.{name}.environment.build"] = {
                "form": "path", "path": str(resolve_local_path(root, environment["build"]))}
        elif environment.get("image"):
            image, _, digest = environment["image"].partition("@")
            result[f"services.{name}.environment.image"] = {"form": "image", "image": image, "digest": digest or None}
        for field in ("saves", "writable"):
            value = (service.get("storage") or {}).get(field)
            if isinstance(value, str):
                result[f"services.{name}.storage.{field}"] = {"form": "path", "path": str(resolve_local_path(root, value))}
    template = document.get("template")
    if isinstance(template, dict) and "id" in template:
        result["template"] = {"form": "registry", "id": template["id"]}
    return result


def order(document: dict, names: Iterable[str] | None = None) -> list[str]:
    """Stable topological start order; selections include transitive dependencies."""
    services = document.get("services")
    if not isinstance(services, dict) or not services:
        raise ManifestError("document must contain a non-empty services mapping")
    declared = list(services)
    roots = declared if names is None else list(names)
    missing = [name for name in roots if name not in services]
    if missing:
        raise ManifestError("unknown service(s): " + ", ".join(missing))

    included: set[str] = set()
    def include(name: str) -> None:
        if name in included:
            return
        included.add(name)
        for dep in services[name].get("depends_on", []):
            if dep not in services:
                raise ManifestError(f"service {name!r} depends on unknown service {dep!r}")
            if dep == name:
                raise ManifestError(f"service {name!r} cannot depend on itself")
            include(dep)
    for name in roots:
        include(name)

    indegree = {name: 0 for name in declared if name in included}
    dependents = {name: [] for name in indegree}
    for name in indegree:
        for dep in services[name].get("depends_on", []):
            indegree[name] += 1
            dependents[dep].append(name)
    ready = [name for name in declared if name in indegree and indegree[name] == 0]
    result = []
    while ready:
        name = ready.pop(0)
        result.append(name)
        for child in dependents[name]:
            indegree[child] -= 1
            if indegree[child] == 0:
                ready.append(child)
                ready.sort(key=declared.index)
    if len(result) != len(included):
        cycle = [name for name in declared if name in included and indegree[name] > 0]
        raise ManifestError("dependency cycle: " + ", ".join(cycle))
    return result


def _schema_errors(document) -> list:
    """Return jsonschema errors for document, sorted by location."""
    try:
        import jsonschema
        # The package-local link points at the canonical schema in ../specs.
        schema_path = Path(__file__).with_name("game-compose.schema.json")
        schema = json.loads(schema_path.read_text(encoding="utf-8"))
        jsonschema.Draft202012Validator.check_schema(schema)
        # JSON Schema format keywords are annotations unless a checker is
        # explicitly supplied. Treat malformed URI values as validation errors.
        errors = sorted(
            jsonschema.Draft202012Validator(
                schema, format_checker=jsonschema.FormatChecker()
            ).iter_errors(document),
            key=lambda error: tuple(map(str, error.absolute_path)),
        )
    except ImportError as exc:
        raise ManifestError("jsonschema is required to validate manifests") from exc
    except (OSError, json.JSONDecodeError, jsonschema.SchemaError) as exc:
        raise ManifestError(f"cannot load valid manifest schema: {exc}") from exc
    return errors


def schema_problems(document) -> list[dict]:
    """Structured schema problems for editors: [{"path": "services.nes.resources", "message": ...}]."""
    return [
        {"path": ".".join(map(str, error.absolute_path)) or "<root>", "message": error.message}
        for error in _schema_errors(document)
    ]


def validate_document(document) -> dict:
    """Schema, URL-source and dependency checks without touching the filesystem."""
    if not isinstance(document, dict):
        raise ManifestError("manifest root must be an object")
    preflight_url_sources(document)  # fail fast before schema/network/runtime work
    errors = _schema_errors(document)
    if errors:
        details = "; ".join(
            f"{'.'.join(map(str, error.absolute_path)) or '<root>'}: {error.message}"
            for error in errors
        )
        raise ManifestError(f"manifest validation failed: {details}")
    for label, source in iter_url_sources(document):
        problem = url_problem(source.get("url"))
        if problem:
            raise ManifestError(f"{label}.url {problem}")
    order(document)  # verifies dependency references and rejects cycles
    return document


def load(path: str | Path) -> dict:
    """Parse, strictly validate, and normalize a YAML/JSON manifest; never runs it."""
    manifest = Path(path).expanduser().resolve(strict=True)
    if not manifest.is_file():
        raise ManifestError(f"manifest is not a file: {manifest}")
    try:
        text = manifest.read_text(encoding="utf-8")
    except OSError as exc:
        raise ManifestError(f"cannot read manifest: {exc}") from exc
    if manifest.suffix.lower() == ".json":
        try:
            document = json.loads(text)
        except json.JSONDecodeError as exc:
            raise ManifestError(f"invalid JSON: {exc}") from exc
    else:
        document = _yaml_load(text)
    validate_document(document)
    _normalize_paths(document, manifest.parent)
    return document


def parse_text(text: str, *, json_format: bool = False):
    """Parse manifest text (YAML by default) with the same strict loader as load()."""
    if json_format:
        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise ManifestError(f"invalid JSON: {exc}") from exc
    return _yaml_load(text)
