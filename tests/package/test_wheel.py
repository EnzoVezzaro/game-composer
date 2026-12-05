"""Regression coverage for package data required by the installed registry CLI."""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import time
import venv
from pathlib import Path

from gamecomposer.registry import DEFAULT_INDEX_URL

ROOT = Path(__file__).resolve().parents[2]


def test_built_wheel_installs_n64_context_and_registry_ls_runs(tmp_path: Path) -> None:
    wheelhouse = tmp_path / "wheelhouse"
    wheelhouse.mkdir()
    # pip resolves pyproject.toml's build-system requirements in an isolated
    # environment, so this exercises the declared setuptools floor directly.
    subprocess.run(
        [sys.executable, "-m", "pip", "wheel", str(ROOT), "--no-deps", "--wheel-dir", str(wheelhouse)],
        check=True,
        cwd=tmp_path,
        capture_output=True,
        text=True,
    )
    wheel, = wheelhouse.glob("kitty_game_composer-*.whl")

    import zipfile

    with zipfile.ZipFile(wheel) as archive:
        members = set(archive.namelist())
        for name in ("Dockerfile", "serve.py", "player.html"):
            member = f"gamecomposer/n64/image/{name}"
            assert member in members
            assert archive.read(member) == (ROOT / "examples/n64/image" / name).read_bytes()

    environment = tmp_path / "venv"
    # A copied uv-managed macOS executable cannot resolve its relative libpython.
    venv.EnvBuilder(with_pip=True, system_site_packages=True, symlinks=os.name != "nt").create(environment)
    python = environment / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    subprocess.run([str(python), "-m", "pip", "install", "--no-deps", str(wheel)],
                   check=True, capture_output=True, text=True)

    inspect_installed = """
import hashlib, json, sysconfig
from pathlib import Path
import gamecomposer.local_catalog as catalog
entry = catalog.console_entry("x86_64")
print(json.dumps({
    "image_dir": str(catalog.IMAGE_DIR),
    "purelib": sysconfig.get_paths()["purelib"],
    "build_context": entry["buildContext"],
    "files": [{**item, "exists": Path(item["localPath"]).is_file(),
               "actual_sha256": hashlib.sha256(Path(item["localPath"]).read_bytes()).hexdigest()}
              for item in entry["files"]],
}))
"""
    installed = json.loads(subprocess.run(
        [str(python), "-c", inspect_installed], check=True, capture_output=True, text=True, cwd=tmp_path
    ).stdout)
    image_dir = Path(installed["image_dir"])
    assert image_dir == Path(installed["purelib"]) / "gamecomposer" / "n64" / "image"
    assert installed["build_context"] == "consoles/gopher64-n64/image"
    assert image_dir.is_dir()
    assert len(installed["files"]) == 3
    for item in installed["files"]:
        assert Path(item["path"]).parent.as_posix() == installed["build_context"]
        assert Path(item["localPath"]) == image_dir / Path(item["path"]).name
        assert item["exists"]
        assert item["actual_sha256"] == item["sha256"]

    cache = (tmp_path / "cache" / "registry"
             / hashlib.sha256(DEFAULT_INDEX_URL.encode("utf-8")).hexdigest()[:16])
    cache.mkdir(parents=True)
    index = (ROOT / "tests/registry/fixtures/expanded-index.json").read_bytes()
    (cache / "index.json").write_bytes(index)
    (cache / "meta.json").write_text(json.dumps({
        "url": DEFAULT_INDEX_URL,
        "fetchedAt": int(time.time()),
        "sha256": hashlib.sha256(index).hexdigest(),
    }), encoding="utf-8")
    env = os.environ.copy()
    env["GAMECOMPOSER_CACHE_DIR"] = str(tmp_path / "cache")
    # Exercise the installed registry CLI with a fetcher that fails immediately,
    # so the cached-index path is tested without any network access.
    offline_registry_cli = """
from gamecomposer.registry import Registry, RegistryUnavailable
from gamecomposer.registry_cli import main

def offline_fetch(url):
    raise RegistryUnavailable(f"network disabled in wheel test: {url}")

raise SystemExit(main(
    ["ls", "--json"],
    registry_factory=lambda: Registry(fetch=offline_fetch),
))
"""
    result = subprocess.run([str(python), "-c", offline_registry_cli],
                            check=True, capture_output=True, text=True, env=env, cwd=tmp_path)
    payload = json.loads(result.stdout)
    assert payload["state"] == "offline"
    assert "Offline, showing cached catalog" in result.stderr
    assert any(entry["id"] == "gopher64-n64" for entry in payload["entries"])
