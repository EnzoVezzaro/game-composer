"""Create named sandbox projects from the registry, and edit their manifests.

``create_*`` is the only place that writes a project.  It stages everything
in a temporary folder, validates the final manifest with ``core.load``, then
moves the folder into place.  Starting the sandbox is a separate, optional
hand-off to the normal ``up`` path.
"""
from __future__ import annotations

import copy
import json
import os
import re
import shutil
import tempfile
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from .core import ManifestError, load, parse_text
from .library import Library, game_source
from .preview import compose, manifest_sha256, validate_text
from .registry import Registry, RegistryError, data_dir, safe_relative

NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$")
MANIFEST = "gamecomposer.yml"
PROJECT_FILE = "project.json"
Runner = Callable[[Path, str, tuple], str]


class SandboxError(ValueError):
    pass


def slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug[:63] or "sandbox"


def _dump_yaml(document: dict) -> str:
    import yaml
    return yaml.safe_dump(document, sort_keys=False, allow_unicode=True, width=120)


def deep_merge(base: dict, overrides: dict) -> dict:
    """New dict with overrides applied; a None value deletes the key."""
    result = copy.deepcopy(base)
    for key, value in (overrides or {}).items():
        if value is None:
            result.pop(key, None)
        elif isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = deep_merge(result[key], value)
        else:
            result[key] = copy.deepcopy(value)
    return result


def _default_runner(path: Path, action: str, names: tuple) -> str:
    from .api import execute
    return execute(path, action, names)


@dataclass
class Sandboxes:
    registry: Registry = field(default_factory=Registry)
    root: Path = field(default_factory=data_dir)
    runner: Runner = _default_runner

    @property
    def projects_dir(self) -> Path:
        return Path(self.root) / "sandboxes"

    # ------------------------------------------------------------ queries
    def list(self) -> list[dict]:
        if not self.projects_dir.is_dir():
            return []
        projects = []
        for folder in sorted(self.projects_dir.iterdir()):
            meta = folder / PROJECT_FILE
            if folder.name.startswith(".") or not meta.is_file():
                continue
            try:
                info = json.loads(meta.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                info = {"name": folder.name, "error": "project.json is unreadable"}
            projects.append({**info, "id": folder.name, "path": str(folder), "manifestPath": str(folder / MANIFEST)})
        return projects

    def get(self, project_id: str) -> dict:
        for project in self.list():
            if project["id"] == project_id:
                return project
        raise SandboxError(f"no sandbox named {project_id!r}")

    def check_name(self, name: str) -> dict:
        """Validate a display name; returns {ok, slug, error}."""
        name = (name or "").strip()
        if not name:
            return {"ok": False, "slug": "", "error": "Name is required."}
        if not NAME.match(name):
            return {"ok": False, "slug": "", "error": "Use 1-64 letters, numbers, spaces, dots, dashes or underscores, starting with a letter or number."}
        slug = slugify(name)
        taken = {p["id"] for p in self.list()} | {p.get("name", "").lower() for p in self.list()}
        if slug in taken or name.lower() in taken or (self.projects_dir / slug).exists():
            return {"ok": False, "slug": slug, "error": f"A sandbox called {name!r} already exists."}
        return {"ok": True, "slug": slug, "error": ""}

    # ------------------------------------------------------------- create
    def plan_template(self, template_id: str, *, overrides: dict | None = None, manifest_text: str | None = None) -> dict:
        """Manifest text for a template after edits, with validation. Writes nothing."""
        entry = self.registry.entry("template", template_id)
        text = manifest_text if manifest_text is not None else self.registry.file(entry["manifest"]).decode("utf-8")
        if overrides:
            checked = validate_text(text)
            if not checked["ok"]:
                return {"ok": False, "manifestText": text, "errors": checked["errors"]}
            text = _dump_yaml(deep_merge(checked["document"], overrides))
        checked = validate_text(text)
        return {"ok": checked["ok"], "manifestText": text, "errors": checked["errors"]}

    def create_from_template(self, template_id: str, name: str, description: str = "", *,
                             overrides: dict | None = None, manifest_text: str | None = None,
                             start: bool = False) -> dict:
        entry = self.registry.entry("template", template_id)
        plan = self.plan_template(template_id, overrides=overrides, manifest_text=manifest_text)
        if not plan["ok"]:
            raise SandboxError("manifest is not valid: " + "; ".join(f"{e['path']}: {e['message']}" for e in plan["errors"]))
        prefix = f"templates/{template_id}/"
        files = [(item, item["path"][len(prefix):]) for item in entry.get("files", [])
                 if item["path"].startswith(prefix) and item["path"] != entry["manifest"]["path"]]
        assets = [(a, a["target"]) for a in entry.get("assets", []) if a.get("target") and not a.get("bundled")]
        source = {"kind": "template", "templateId": template_id, "templateVersion": entry.get("version")}
        return self._materialise(name, description, plan["manifestText"], files, assets, [], source, start)

    def create_from_parts(self, name: str, description: str = "", *, console_id: str, game_id: str,
                          controller_id: str, mapping: dict | None = None, overrides: dict | None = None,
                          library: Library | None = None, start: bool = False) -> dict:
        """Compose console + game + controller into a new sandbox."""
        library = library or Library(self.root)
        game = self._game(game_id, library)
        check = self.check_name(name)
        if not check["ok"]:
            raise SandboxError(check["error"])
        composed = compose(self.registry, name=check["slug"], console_id=console_id, game=game,
                           controller_id=controller_id, mapping=mapping)
        document = deep_merge(composed["document"], overrides or {})
        document["services"][composed["service"]]["game"]["source"]["sha256"] = game["sha256"]
        text = _dump_yaml(document)
        checked = validate_text(text)
        if not checked["ok"]:
            raise SandboxError("manifest is not valid: " + "; ".join(f"{e['path']}: {e['message']}" for e in checked["errors"]))
        files = [(item, item["target"]) for item in composed["files"]]
        rom = [(game_source(game, self.registry), f"assets/{game['fileName']}")]
        source = {"kind": "parts", "consoleId": console_id, "gameId": game_id, "controllerId": controller_id}
        return self._materialise(name, description, text, files, [], rom, source, start)

    def _game(self, game_id: str, library: Library) -> dict:
        try:
            item = library.game(game_id)
            return {**item, "title": item.get("title") or item["name"]}
        except ValueError:
            entry = self.registry.entry("game", game_id)
            return {"id": game_id, "source": "registry", "name": entry["name"], "title": entry["name"],
                    "platform": entry["platform"], "fileName": entry["rom"]["fileName"], "sha256": entry["rom"]["sha256"]}

    def _materialise(self, name, description, manifest_text, files, assets, raw, source, start) -> dict:
        check = self.check_name(name)
        if not check["ok"]:
            raise SandboxError(check["error"])
        description = (description or "").strip()
        if len(description) > 500:
            raise SandboxError("Description must be 500 characters or fewer.")
        checked = validate_text(manifest_text)
        document = {**checked["document"], "name": check["slug"]}
        manifest_text = _dump_yaml(document)
        self.projects_dir.mkdir(parents=True, exist_ok=True)
        staging = Path(tempfile.mkdtemp(prefix=".staging-", dir=self.projects_dir))
        try:
            for item, target in files:
                _write(staging, target, self.registry.file(item))
            for asset, target in assets:
                _write(staging, target, self.registry.download(asset["url"], asset["sha256"], asset.get("size")))
            for data, target in raw:
                if isinstance(data, Path):
                    destination = staging / safe_relative(target, "project file")
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(data, destination)
                else:
                    _write(staging, target, data)
            _write(staging, MANIFEST, manifest_text.encode("utf-8"))
            load(staging / MANIFEST)  # full validation incl. local paths, before it becomes visible
            meta = {"name": name.strip(), "description": description, "slug": check["slug"],
                    "createdAt": int(time.time()), "source": source, "registry": self.registry.index_url,
                    "manifestSha256": manifest_sha256(manifest_text), "lastAction": "created"}
            _write(staging, PROJECT_FILE, json.dumps(meta, indent=2).encode("utf-8"))
            final = self.projects_dir / check["slug"]
            os.rename(staging, final)
        except BaseException:
            shutil.rmtree(staging, ignore_errors=True)
            raise
        project = self.get(check["slug"])
        if start:
            project["upResult"] = self.start(project["id"])
        return project

    def start(self, project_id: str, services: tuple = ()) -> str:
        project = self.get(project_id)
        result = self.runner(Path(project["manifestPath"]), "up", tuple(services))
        self._touch(project_id, "up")
        return result

    # --------------------------------------------------------------- edit
    def read_manifest(self, project_id: str) -> dict:
        project = self.get(project_id)
        text = Path(project["manifestPath"]).read_text(encoding="utf-8")
        return {"project": project, "manifestText": text, **{k: v for k, v in validate_text(text).items() if k != "document"}}

    def save_manifest(self, project_id: str, text: str) -> dict:
        """Validate and save an edited manifest. Keeps the previous one as gamecomposer.yml.bak."""
        project = self.get(project_id)
        checked = validate_text(text)
        if not checked["ok"]:
            return {"ok": False, "saved": False, "errors": checked["errors"]}
        folder = Path(project["path"])
        candidate = folder / ".gamecomposer.candidate.yml"
        candidate.write_text(text, encoding="utf-8")
        try:
            load(candidate)
        except ManifestError as exc:
            candidate.unlink(missing_ok=True)
            return {"ok": False, "saved": False, "errors": [{"path": "<files>", "message": str(exc)}]}
        manifest = folder / MANIFEST
        shutil.copy2(manifest, folder / (MANIFEST + ".bak"))
        os.replace(candidate, manifest)
        self._touch(project_id, "manifest saved", manifestSha256=manifest_sha256(text))
        return {"ok": True, "saved": True, "errors": []}

    def export_manifest(self, project_id: str, destination: str) -> dict:
        project = self.get(project_id)
        target = Path(destination).expanduser().resolve()
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(project["manifestPath"], target)
        return {"path": str(target)}

    def duplicate(self, project_id: str, name: str, description: str = "") -> dict:
        source = self.get(project_id)
        check = self.check_name(name)
        if not check["ok"]:
            raise SandboxError(check["error"])
        description = (description or "").strip()
        if len(description) > 500:
            raise SandboxError("Description must be 500 characters or fewer.")
        final = self.projects_dir / check["slug"]
        if final.exists():
            raise SandboxError(f"A sandbox named {name.strip()!r} already exists.")
        shutil.copytree(source["path"], final)
        try:
            manifest = final / MANIFEST
            document = parse_text(manifest.read_text(encoding="utf-8"))
            document["name"] = check["slug"]
            text = _dump_yaml(document)
            if not validate_text(text)["ok"]:
                raise SandboxError("manifest is not valid")
            manifest.write_text(text, encoding="utf-8")
            meta_path = final / PROJECT_FILE
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            meta.update(name=name.strip(), description=description, slug=check["slug"],
                        createdAt=int(time.time()), lastAction="duplicated",
                        manifestSha256=manifest_sha256(text))
            meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
        except BaseException:
            shutil.rmtree(final, ignore_errors=True)
            raise
        return self.get(check["slug"])

    def _touch(self, project_id: str, action: str, **fields) -> None:
        meta_path = self.projects_dir / project_id / PROJECT_FILE
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        meta.update({"lastAction": action, "lastActionAt": int(time.time()), **fields})
        meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")


def _write(root: Path, relative: str, data: bytes) -> None:
    target = root / safe_relative(relative, "project file")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)


__all__ = ["Sandboxes", "SandboxError", "deep_merge", "slugify", "RegistryError"]
