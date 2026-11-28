"""Docker-style sandbox instances for Game Composer projects.

One manifest can run any number of independent instances. Each instance owns
one Kiri container per service, its own save/user-data directories and a host
port that Kiri assigns, so instances never collide with each other.

Identity
--------
* ``project``  12-hex id derived from the resolved manifest path.
* ``instance`` short id, ``[a-z0-9]{1,16}``. ``"1"`` is the default instance;
  ``up --new`` allocates the smallest free positive integer.
* ``service``  manifest service name.

Container names: the default instance keeps the original name
``gc-<project>-<service>`` (so sandboxes created by earlier versions are still
managed); any other instance is ``gc-<project>_<instance>-<service>``. The
``_`` cannot appear in a project id or an instance id, so names never collide.

Every container carries labels, and the labels (not the name) are the source of
truth when listing: ``gamecomposer.managed``, ``gamecomposer.project``,
``gamecomposer.instance``, ``gamecomposer.service``, ``gamecomposer.manifest``
(absolute manifest path), ``gamecomposer.name`` (manifest ``name``) and
``gamecomposer.template`` (template directory id, or empty). Containers made
before instances existed have no instance/manifest label; they are reported as
instance ``"1"`` with ``manifest: null``.

``list_instances`` returns one record per container, read from Kiri, so the
list survives any client restart. See ``docs/instances.md`` for the schema.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Callable

DEFAULT_INSTANCE = "1"
_INSTANCE_ID = re.compile(r"^[a-z0-9]{1,16}$")
_LABEL_TEXT = re.compile(r"^[^\x00-\x1f\x7f]{0,1024}$")

Runner = Callable[..., object]


def normalize_instance(value: str | None) -> str:
    """Return a validated instance id; ``None``/empty means the default."""
    if value is None or value == "":
        return DEFAULT_INSTANCE
    if not isinstance(value, str) or not _INSTANCE_ID.fullmatch(value):
        raise ValueError(
            f"invalid instance id {value!r}: use 1-16 lowercase letters or digits"
        )
    return value


def container_name(project_id: str, instance: str, service: str) -> str:
    instance = normalize_instance(instance)
    if instance == DEFAULT_INSTANCE:
        return f"gc-{project_id}-{service}"[:120]
    return f"gc-{project_id}_{instance}-{service}"[:120]


def storage_path(root: Path, declared: Path, instance: str) -> Path:
    """Per-instance save/user directory.

    The default instance keeps the manifest path. Other instances get
    ``<project>/.gamecomposer/instances/<id>/<declared path>`` so two copies of
    one game never write the same save file.
    """
    instance = normalize_instance(instance)
    if instance == DEFAULT_INSTANCE:
        return declared
    resolved_root = root.resolve()
    relative = declared.resolve(strict=False).relative_to(resolved_root)
    return resolved_root / ".gamecomposer" / "instances" / instance / relative


def template_id(manifest: Path) -> str:
    """``templates/<id>/gamecomposer.yml`` -> ``<id>``; otherwise empty."""
    parent = manifest.parent
    return parent.name if parent.parent.name == "templates" else ""


def identity_labels(project_id: str, instance: str, service: str, manifest: Path, name: str) -> list[str]:
    values = {
        "gamecomposer.managed": "true",
        "gamecomposer.project": project_id,
        "gamecomposer.instance": normalize_instance(instance),
        "gamecomposer.service": service,
        "gamecomposer.manifest": str(manifest),
        "gamecomposer.name": name,
        "gamecomposer.template": template_id(manifest),
    }
    args: list[str] = []
    for key, value in values.items():
        if not isinstance(value, str) or not _LABEL_TEXT.fullmatch(value):
            raise ValueError(f"cannot store {key} as a Kiri label: {value!r}")
        args.extend(["--label", f"{key}={value}"])
    return args


def _published(info: dict) -> tuple[str | None, int | None, int | None]:
    ports = (info.get("NetworkSettings") or {}).get("Ports") or {}
    for key in sorted(ports):
        mappings = ports[key] or []
        for mapping in mappings:
            host = mapping.get("HostPort") if isinstance(mapping, dict) else None
            if host:
                try:
                    container_port = int(str(key).split("/", 1)[0])
                    host_port = int(host)
                except ValueError:
                    continue
                return f"http://127.0.0.1:{host_port}/", host_port, container_port
    return None, None, None


def record(info: dict) -> dict | None:
    """Turn ``kiri container inspect`` JSON into one instance record."""
    labels = (info.get("Config") or {}).get("Labels") or {}
    if labels.get("gamecomposer.managed") != "true":
        return None
    state = info.get("State") or {}
    status = state.get("Status") or "unknown"
    url, host_port, container_port = _published(info) if status == "running" else (None, None, None)
    return {
        "container": str(info.get("Name") or "").lstrip("/"),
        "id": str(info.get("Id") or "")[:12],
        "project": labels.get("gamecomposer.project") or "",
        "instance": labels.get("gamecomposer.instance") or DEFAULT_INSTANCE,
        "service": labels.get("gamecomposer.service") or "",
        "manifest": labels.get("gamecomposer.manifest") or None,
        "name": labels.get("gamecomposer.name") or None,
        "template": labels.get("gamecomposer.template") or None,
        "state": status,
        "running": bool(state.get("Running")),
        "url": url,
        "hostPort": host_port,
        "containerPort": container_port,
        "image": (info.get("Config") or {}).get("Image") or "",
        "created": info.get("Created") or None,
    }


def _sort_key(item: dict) -> tuple:
    instance = item["instance"]
    numeric = int(instance) if instance.isdigit() else 10**9
    return (item["manifest"] or "~", item["project"], numeric, instance, item["service"])


def list_instances(run: Runner, base: tuple[str, ...], project_id: str | None = None) -> list[dict]:
    """Every Game Composer container Kiri knows about (optionally one project)."""
    args = ["ps", "-a", "--filter", "label=gamecomposer.managed=true"]
    if project_id:
        args += ["--filter", f"label=gamecomposer.project={project_id}"]
    listed = run(base, *args, "--format", "{{.ID}}")
    ids = [line.strip() for line in listed.stdout.splitlines() if line.strip()]
    if not ids:
        return []
    inspected = run(base, "container", "inspect", "--format", "json", *ids, check=False)
    try:
        data = json.loads(inspected.stdout or "[]")
    except ValueError as exc:
        raise RuntimeError(f"could not read Kiri container list: {exc}") from exc
    if isinstance(data, dict):
        data = [data]
    records = [item for item in (record(info) for info in data if isinstance(info, dict)) if item]
    if project_id:
        records = [item for item in records if item["project"] == project_id]
    return sorted(records, key=_sort_key)


def allocate(existing: list[dict]) -> str:
    """Smallest positive integer id not used by any existing instance."""
    used = {item["instance"] for item in existing}
    candidate = 1
    while str(candidate) in used:
        candidate += 1
    return str(candidate)
