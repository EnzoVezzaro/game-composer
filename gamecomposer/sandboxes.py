"""Create named sandbox projects from the registry, and edit their manifests.

``create_*`` is the only place that writes a project.  It stages everything
in a temporary folder, validates the final manifest with ``core.load``, then
moves the folder into place.  Starting the sandbox is a separate, optional
hand-off to the normal ``up`` path.
"""
from __future__ import annotations

import copy
import hashlib
import json
import os
import re
import shutil
import tempfile
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from .core import ManifestError, load, parse_text, iter_local_references, resolve_local_path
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
                if not isinstance(info, dict) or not isinstance(info.get("name"), str):
                    raise ValueError("project metadata must be an object with a name")
            except (OSError, ValueError):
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
                          library: Library | None = None, manifest_text: str | None = None, start: bool = False) -> dict:
        """Compose console + game + controller into a new sandbox.

        ``manifest_text`` is the wizard's edited manifest. The selected game's
        path source must still point at ``./assets/<file>``; its verified
        sha256 is written there, so the exported manifest is portable and
        ``core.load`` checks the copy before the sandbox starts.
        """
        library = library or Library(self.root)
        game = self._game(game_id, library)
        check = self.check_name(name)
        if not check["ok"]:
            raise SandboxError(check["error"])
        parts = library.resolve_parts(console_id, controller_id, mapping)
        composed = compose(self.registry, name=check["slug"], game=game, **parts)
        if manifest_text:
            checked = validate_text(manifest_text)
            if not checked["ok"]:
                raise SandboxError("manifest is not valid: " + "; ".join(
                    f"{e['path']}: {e['message']}" for e in checked["errors"]))
            document = checked["document"]
        else:
            document = composed["document"]
        document = deep_merge(document, overrides or {})
        expected = f"./assets/{game['fileName']}"
        services = document.get("services") or {}
        matches = [key for key, service in services.items()
                   if isinstance(service, dict)
                   and service.get("game", {}).get("source", {}).get("path") == expected]
        if len(matches) != 1:
            raise SandboxError(f"the manifest must keep exactly one game source at {expected}")
        document["services"][matches[0]]["game"]["source"]["sha256"] = game["sha256"]
        text = _dump_yaml(document)
        checked = validate_text(text)
        if not checked["ok"]:
            raise SandboxError("manifest is not valid: " + "; ".join(f"{e['path']}: {e['message']}" for e in checked["errors"]))
        files = [(item, item["target"]) for item in composed["files"]]
        rom = [(game_source(game, self.registry), f"assets/{game['fileName']}")]
        rom += [(Path(host), target) for host, target in composed.get("local", [])]
        source = {"kind": "parts", "consoleId": console_id, "gameId": game_id, "controllerId": controller_id}
        return self._materialise(name, description, text, files, [], rom, source, start,
                                 seed=composed.get("seed", []))

    def create_from_url_assets(self, name: str, description: str, *, emulator: dict, game: dict,
                               console_id: str, controller_id: str, library: Library,
                               mapping: dict | None = None, overrides: dict | None = None,
                               manifest_text: str | None = None, start: bool = False) -> dict:
        """Create a sandbox from two catalogued URL assets (emulator + game).

        Both assets already live in the local content-addressed store, so the
        manifest uses verified local paths: no download happens at launch.
        """
        check = self.check_name(name)
        if not check["ok"]:
            raise SandboxError(check["error"])
        parts = library.resolve_parts(console_id, controller_id, mapping)
        descriptor = {"id": game["id"], "title": game.get("name") or game.get("title") or "game",
                      "platform": game["platform"], "fileName": game["fileName"], "sha256": game["sha256"]}
        composed = compose(self.registry, name=check["slug"], game=descriptor, **parts)
        document = deep_merge(composed["document"], overrides or {})
        if manifest_text:
            edited = validate_text(manifest_text)
            if not edited["ok"]:
                raise SandboxError("manifest is not valid: " + "; ".join(
                    f"{e['path']}: {e['message']}" for e in edited["errors"]))
            document = edited["document"]
        service = document["services"][composed["service"]]
        emulator_file = emulator["fileName"]
        service["emulator"]["source"] = {"path": f"./assets/{emulator_file}", "sha256": emulator["sha256"]}
        # The wizard's preview uses URL sources; the created project uses the
        # verified local copies so launch never depends on the network.
        service["game"]["source"] = {"path": f"./assets/{game['fileName']}", "sha256": game["sha256"]}
        text = _dump_yaml(document)
        checked = validate_text(text)
        if not checked["ok"]:
            raise SandboxError("manifest is not valid: " + "; ".join(
                f"{e['path']}: {e['message']}" for e in checked["errors"]))
        files = [(item, item["target"]) for item in composed["files"]]
        rom = [(Path(emulator["storedPath"]), f"assets/{emulator_file}"),
               (game_source(game, self.registry), f"assets/{game['fileName']}")]
        source = {"kind": "urls", "consoleId": console_id, "controllerId": controller_id,
                  "gameId": game["id"], "emulatorId": emulator["id"]}
        return self._materialise(name, description, text, files, [], rom, source, start)

    def _game(self, game_id: str, library: Library) -> dict:
        try:
            item = library.game(game_id)
            return {**item, "title": item.get("title") or item["name"]}
        except ValueError:
            entry = self.registry.entry("game", game_id)
            return {"id": game_id, "source": "registry", "name": entry["name"], "title": entry["name"],
                    "platform": entry["platform"], "fileName": entry["rom"]["fileName"], "sha256": entry["rom"]["sha256"]}

    def _materialise(self, name, description, manifest_text, files, assets, raw, source, start, seed=()) -> dict:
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
                    if data.is_dir():
                        shutil.copytree(data, destination, symlinks=False, dirs_exist_ok=True,
                                        ignore=shutil.ignore_patterns(".gamecomposer", ".git"))
                    else:
                        shutil.copyfile(data, destination)
                else:
                    _write(staging, target, data)
            # URL sources already verified into the Library: pre-seed the
            # project's content-addressed cache so the first up needs no
            # download (the runtime re-hashes before it trusts the file).
            for stored, digest, filename in seed:
                cached = staging / ".gamecomposer" / "cache" / digest.lower() / safe_relative(filename, "cache file")
                cached.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(stored, cached)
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

    def export_manifest(self, project_id: str, destination: str, *, copy_files: bool = True) -> dict:
        """Copy the manifest (and, by default, the local files it references) to ``destination``.

        The exported folder runs as-is with ``gamecompose --file <destination> up``:
        relative path sources and a local image build context travel with the yml.
        """
        project = self.get(project_id)
        source_dir = Path(project["path"])
        target = Path(destination).expanduser().resolve()
        document = load(source_dir / MANIFEST)
        copied: list[str] = []
        transfers = {}
        if copy_files and target.parent != source_dir.resolve():
            for _, holder, key, _ in iter_local_references(document):
                value = holder[key]
                source = resolve_local_path(source_dir, value).resolve()
                if source.is_dir() and target.parent.is_relative_to(source):
                    raise SandboxError("export destination must be outside its source folders")
                if value.startswith("/"):
                    digest = hashlib.sha256(value.encode("utf-8")).hexdigest()[:16]
                    relative = f".kitty-imports/{digest}/{source.name or 'root'}"
                    holder[key] = f"./{relative}"
                else:
                    relative = value[2:]
                destination_path = (target.parent / relative).resolve()
                if not destination_path.is_relative_to(target.parent):
                    raise SandboxError(f"export path escapes destination: {relative}")
                if source.is_dir():
                    for child in source.rglob("*"):
                        child_target = destination_path / child.relative_to(source)
                        if not child_target.resolve().is_relative_to(target.parent):
                            raise SandboxError(f"export path escapes destination: {relative}/{child.relative_to(source)}")
                transfers[relative] = (source, destination_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        for relative, (source, destination_path) in transfers.items():
            if source.is_dir():
                shutil.copytree(source, destination_path, dirs_exist_ok=True)
            else:
                destination_path.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, destination_path)
            copied.append(relative)
        # Absolute inputs become verified project-relative copies in the export.
        # Keep the original text when no rewriting was necessary.
        original_text = (source_dir / MANIFEST).read_text(encoding="utf-8")
        text = original_text if parse_text(original_text) == document else _dump_yaml(document)
        if target != (source_dir / MANIFEST).resolve():
            target.write_text(text, encoding="utf-8")
        return {"path": str(target), "copiedFiles": copied}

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
        staging = Path(tempfile.mkdtemp(prefix=".staging-", dir=self.projects_dir))
        try:
            shutil.copytree(source["path"], staging, dirs_exist_ok=True)
            manifest = staging / MANIFEST
            document = parse_text(manifest.read_text(encoding="utf-8"))
            document["name"] = check["slug"]
            text = _dump_yaml(document)
            if not validate_text(text)["ok"]:
                raise SandboxError("manifest is not valid")
            manifest.write_text(text, encoding="utf-8")
            load(manifest)
            meta_path = staging / PROJECT_FILE
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            meta.update(name=name.strip(), description=description, slug=check["slug"],
                        createdAt=int(time.time()), lastAction="duplicated",
                        manifestSha256=manifest_sha256(text))
            meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
            os.rename(staging, final)
        except BaseException:
            shutil.rmtree(staging, ignore_errors=True)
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
