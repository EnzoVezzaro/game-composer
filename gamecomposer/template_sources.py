"""Templates from a pinned URL or a local folder, for the Create wizard.

A registry template is picked by id (``Sandboxes.create_from_template``).
This module adds the other two forms:

* ``{"url", "sha256"}``: an HTTPS ``gamecomposer.yml``, fetched through the
  registry's content-addressed cache and checked against the pin. Its path
  sources must be URLs, because there is no folder to copy files from.
* ``{"path"}``: a local template folder holding ``gamecomposer.yml`` plus the
  files it references. The folder is copied into the new project; nothing is
  uploaded.

Either way the created manifest records the origin in its ``template`` block.
"""
from __future__ import annotations

from pathlib import Path

from .core import (
    ManifestError,
    _resolve_project_path,
    iter_local_references,
    resolve_local_path,
    url_problem,
)
from .preview import validate_text
from .registry import IntegrityError
from .sandboxes import MANIFEST, SandboxError, Sandboxes, _dump_yaml

MAX_TEMPLATE_BYTES = 2 * 1024 * 1024
MAX_FOLDER_FILES = 2000
MAX_FOLDER_BYTES = 4 * 1024 ** 3


def _folder(path: str) -> Path:
    text = str(path or "").strip()
    candidate = Path(text).expanduser()
    if not text or not candidate.is_absolute():
        raise SandboxError("choose a template folder (an absolute path)")
    folder = candidate.resolve()
    if not folder.is_dir():
        raise SandboxError(f"template folder not found: {folder}")
    if not (folder / MANIFEST).is_file():
        raise SandboxError(f"{folder} has no {MANIFEST}")
    return folder


def _read(sandboxes: Sandboxes, source: dict) -> tuple[str, dict, Path | None]:
    """Manifest text, the provenance block and (for a folder) its location."""
    if bool(source.get("url")) == bool(source.get("path")):
        raise SandboxError("give a template URL or a template folder, not both")
    if source.get("url"):
        problem = url_problem(source["url"])
        if problem:
            raise SandboxError(f"template URL {problem}")
        digest = str(source.get("sha256") or "").lower()
        if len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest):
            raise SandboxError("a template URL needs its SHA-256 pin (64 hex characters)")
        try:
            data = sandboxes.registry.download(source["url"], digest)
        except IntegrityError as exc:
            raise SandboxError(f"template SHA-256 mismatch: {exc}") from exc
        if len(data) > MAX_TEMPLATE_BYTES:
            raise SandboxError("template manifest is larger than 2 MiB")
        return data.decode("utf-8"), {"url": source["url"], "sha256": digest, "maxBytes": MAX_TEMPLATE_BYTES}, None
    folder = _folder(source["path"])
    return (folder / MANIFEST).read_text(encoding="utf-8"), {"path": str(folder)}, folder


def _with_template(text: str, provenance: dict) -> tuple[str, dict]:
    checked = validate_text(text)
    if not checked["ok"]:
        return text, checked
    document = {**checked["document"], "template": provenance}
    text = _dump_yaml(document)
    return text, validate_text(text)


def plan(sandboxes: Sandboxes, source: dict) -> dict:
    """Manifest text for a URL or folder template, with validation. Writes nothing."""
    text, provenance, folder = _read(sandboxes, source)
    text, checked = _with_template(text, provenance)
    missing = []
    errors = list(checked["errors"])
    if checked["ok"]:
        for label, holder, key, directory in iter_local_references(checked["document"]):
            if label == "template":
                continue
            value = holder[key]
            if folder is None and not value.startswith("/"):
                missing.append({"field": label, "path": value})
                continue
            root = folder or Path.cwd()
            try:
                normalized = _resolve_project_path(
                    root, value, label, must_exist=False, directory=directory, allow_absolute=True,
                )
            except ManifestError as exc:
                errors.append({"path": label, "message": str(exc)})
                continue
            candidate = resolve_local_path(root, normalized)
            invalid_type = (directory is True and not candidate.is_dir()) or (
                directory is False and not candidate.is_file()
            )
            if not candidate.exists() or invalid_type:
                missing.append({"field": label, "path": value})
    return {"ok": checked["ok"] and not missing and not errors, "manifestText": text, "errors": errors,
            "missingFiles": missing, "template": provenance}


def _folder_files(folder: Path) -> list[tuple[Path, str]]:
    files, total = [], 0
    for path in sorted(folder.rglob("*")):
        relative = path.relative_to(folder).as_posix()
        if path.is_symlink() or relative == MANIFEST:
            continue
        if relative.split("/")[0] in {".gamecomposer", ".git", "data"} or relative.endswith(".bak"):
            continue
        if path.is_dir():
            if any(path.iterdir()):
                continue
        elif path.is_file():
            total += path.stat().st_size
        else:
            continue
        files.append((path, relative))
        if len(files) > MAX_FOLDER_FILES or total > MAX_FOLDER_BYTES:
            raise SandboxError(f"template folder {folder} is too large to copy")
    return files


def create(sandboxes: Sandboxes, source: dict, name: str, description: str = "", *,
           manifest_text: str | None = None, start: bool = False) -> dict:
    """Create a sandbox from a URL or folder template."""
    planned = plan(sandboxes, source)
    if planned["missingFiles"]:
        raise SandboxError("the template needs files it does not include: " + ", ".join(
            f"{m['field']} -> {m['path']}" for m in planned["missingFiles"]))
    if not planned["ok"]:
        raise SandboxError("template manifest is not valid: " + "; ".join(
            f"{e['path']}: {e['message']}" for e in planned["errors"]))
    text = planned["manifestText"]
    if manifest_text:
        text, checked = _with_template(manifest_text, planned["template"])
        if not checked["ok"]:
            raise SandboxError("manifest is not valid: " + "; ".join(
                f"{e['path']}: {e['message']}" for e in checked["errors"]))
    folder = Path(planned["template"]["path"]) if "path" in planned["template"] else None
    raw = _folder_files(folder) if folder else []
    origin = {"kind": "template-source", **planned["template"]}
    return sandboxes._materialise(name, description, text, [], [], raw, origin, start)


__all__ = ["create", "plan"]
