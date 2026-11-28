"""Public Python SDK for Game Composer projects."""

from __future__ import annotations

from pathlib import Path
from typing import Iterable, Protocol, runtime_checkable

from .api import execute
from .core import load


@runtime_checkable
class RuntimeAdapter(Protocol):
    """Minimal contract implemented by Game Composer runtime adapters."""

    name: str

    def capabilities(self) -> set[str]:
        """Return concrete capabilities available on the current host."""
        ...

    def invoke(self, manifest_path: Path, action: str, services: Iterable[str] = ()) -> str:
        """Run one lifecycle action and return its human-readable result."""
        ...


def load_manifest(path: str | Path) -> dict:
    """Load, validate, and normalize a manifest without starting any process."""
    return load(path)


def run_project(
    path: str | Path,
    action: str = "config",
    services: Iterable[str] = (),
    instance: str | None = None,
    new_instance: bool = False,
) -> str:
    """Use the same validation and runtime path as the CLI and desktop app."""
    if instance or new_instance:
        return execute(path, action, services, instance=instance, new_instance=new_instance)
    return execute(path, action, services)
