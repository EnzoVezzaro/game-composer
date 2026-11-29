"""Every source kind in gamecomposer.yml, in both forms: local path and pinned URL.

Kinds: emulator, game, controller profile, runtime (image vs build),
template, saves and extra mounts. No network: URL downloads are faked.
"""
from __future__ import annotations

import copy
import hashlib
import io
import json
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

from gamecomposer import api, runtime
from gamecomposer.config import resolve
from gamecomposer.core import ManifestError, load, validate_document

REPO = Path(__file__).resolve().parents[2]
EXAMPLES = REPO / "examples" / "sources"
SHA = "a" * 64


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def write_manifest(folder: Path, document: dict) -> Path:
    path = folder / "gamecomposer.yml"
    path.write_text(yaml.safe_dump(document, sort_keys=False), encoding="utf-8")
    return path


@pytest.fixture
def project(tmp_path):
    """A copy of the all-local example in a throwaway folder."""
    folder = tmp_path / "local"
    shutil.copytree(EXAMPLES / "local", folder)
    return folder


def local_doc(project: Path) -> dict:
    return yaml.safe_load((project / "gamecomposer.yml").read_text(encoding="utf-8"))


# ---------------------------------------------------------------- examples

@pytest.mark.parametrize("name", ["local", "remote", "mixed"])
def test_examples_load_validate_and_resolve(name):
    manifest = EXAMPLES / name / "gamecomposer.yml"
    loaded = load(manifest)
    assert resolve(yaml.safe_load(manifest.read_text(encoding="utf-8"))).data["name"] == loaded["name"]
    printed = json.loads(api.execute(manifest, "config"))
    resolved = printed["x-resolved"]
    assert {"services.nes.emulator.source", "services.nes.game.source", "services.nes.controls.profile",
            "services.nes.storage.saves", "template"} <= set(resolved)
    for label, entry in resolved.items():
        if entry["form"] == "path":
            assert Path(entry["path"]).is_absolute(), label
        if entry["form"] == "url":
            assert entry["cache"].endswith(f"/{entry['sha256']}/" + Path(entry["cache"]).name)


def test_all_local_example_uses_only_paths():
    resolved = json.loads(api.execute(EXAMPLES / "local" / "gamecomposer.yml", "config"))["x-resolved"]
    assert {entry["form"] for entry in resolved.values()} == {"path"}
    assert Path(resolved["services.nes.environment.build"]["path"]).is_dir()


def test_all_remote_example_uses_only_urls_and_a_digest_image():
    resolved = json.loads(api.execute(EXAMPLES / "remote" / "gamecomposer.yml", "config"))["x-resolved"]
    forms = {label: entry["form"] for label, entry in resolved.items() if ".storage.saves" not in label
             and ".storage.writable" not in label}
    assert set(forms.values()) == {"url", "image"}
    image = resolved["services.nes.environment.image"]
    assert image["image"] == "python:3.12-alpine" and image["digest"].startswith("sha256:")


def test_mixed_example_mixes_both_forms():
    resolved = json.loads(api.execute(EXAMPLES / "mixed" / "gamecomposer.yml", "config"))["x-resolved"]
    assert resolved["services.nes.emulator.source"]["form"] == "url"
    assert resolved["services.nes.game.source"]["form"] == "path"
    assert resolved["services.nes.controls.profile"]["form"] == "url"
    assert resolved["template"] == {"form": "registry", "id": "02-nes-local-homebrew"}


# ------------------------------------------------------- local path form

def test_relative_paths_resolve_against_the_manifest_folder(project, monkeypatch, tmp_path):
    elsewhere = tmp_path / "cwd"
    elsewhere.mkdir()
    monkeypatch.chdir(elsewhere)
    resolved = json.loads(api.execute(project / "gamecomposer.yml", "config"))["x-resolved"]
    assert resolved["services.nes.game.source"]["path"] == str((project / "games" / "green.nes").resolve())
    assert resolved["template"]["path"] == str((project / "template").resolve())


@pytest.mark.parametrize("kind", ["emulator", "game", "profile", "mount"])
def test_absolute_paths_are_accepted_for_file_sources(project, tmp_path, kind):
    outside = tmp_path / "outside"
    outside.mkdir()
    target = outside / "asset.bin"
    target.write_bytes(b"absolute")
    document = local_doc(project)
    service = document["services"]["nes"]
    source = {"path": str(target), "sha256": sha(b"absolute")}
    if kind == "emulator":
        service["emulator"]["source"] = source
    elif kind == "game":
        service["game"]["source"] = source
    elif kind == "profile":
        service["controls"]["profile"] = source
    else:
        service["storage"]["mounts"] = [{"source": source, "target": "/opt/extras/asset.bin"}]
    loaded = load(write_manifest(project, document))
    printed = json.loads(api.execute(project / "gamecomposer.yml", "config"))["x-resolved"]
    assert str(target) in [entry.get("path") for entry in printed.values()]
    assert loaded["name"] == "sources-all-local"


def test_absolute_build_context_and_template_folder(project, tmp_path):
    build = tmp_path / "abs-image"
    shutil.copytree(project / "image", build)
    template = tmp_path / "abs-template"
    shutil.copytree(project / "template", template)
    document = local_doc(project)
    document["services"]["nes"]["environment"]["build"] = str(build)
    document["template"] = {"path": str(template)}
    loaded = load(write_manifest(project, document))
    assert loaded["services"]["nes"]["environment"]["build"] == str(build)
    assert loaded["template"]["path"] == str(template)


@pytest.mark.parametrize("value", ["./games/../../secret.nes", "./../outside.nes", "/tmp/../etc/passwd",
                                   "games/green.nes", "~/green.nes", "file:///etc/passwd"])
def test_unsafe_or_ambiguous_paths_are_rejected(project, value):
    document = local_doc(project)
    document["services"]["nes"]["game"]["source"] = {"path": value}
    with pytest.raises(ManifestError):
        load(write_manifest(project, document))


def test_symlink_escaping_the_project_is_rejected(project, tmp_path):
    secret = tmp_path / "secret.nes"
    secret.write_bytes(b"x")
    (project / "games" / "link.nes").symlink_to(secret)
    document = local_doc(project)
    document["services"]["nes"]["game"]["source"] = {"path": "./games/link.nes"}
    with pytest.raises(ManifestError, match="escapes the manifest directory"):
        load(write_manifest(project, document))


@pytest.mark.parametrize("where", ["game", "profile", "mount", "build", "template"])
def test_unreachable_paths_name_the_field_and_the_resolved_location(project, where):
    document = local_doc(project)
    service = document["services"]["nes"]
    if where == "game":
        service["game"]["source"] = {"path": "./games/missing.nes"}
        field = "services.nes.game.source.path"
    elif where == "profile":
        service["controls"]["profile"] = {"path": "./controller/missing.json"}
        field = "services.nes.controls.profile.path"
    elif where == "mount":
        service["storage"]["mounts"] = [{"source": {"path": "./extras/missing.txt"}, "target": "/opt/x"}]
        field = r"services.nes.storage.mounts\[0\].source.path"
    elif where == "build":
        service["environment"]["build"] = "./no-image"
        field = "services.nes.environment.build"
    else:
        document["template"] = {"path": "./no-template"}
        field = "template.path"
    with pytest.raises(ManifestError, match=field + r" (does not exist|is missing).*resolved to /"):
        load(write_manifest(project, document))


def test_local_sha256_mismatch_names_both_digests(project):
    document = local_doc(project)
    document["services"]["nes"]["controls"]["profile"]["sha256"] = SHA
    with pytest.raises(ManifestError, match=r"controls\.profile\.sha256 does not match.*expected a{64}, got [0-9a-f]{64}"):
        load(write_manifest(project, document))


def test_saves_stay_project_relative(project):
    document = local_doc(project)
    document["services"]["nes"]["storage"]["saves"] = "/tmp/saves"
    with pytest.raises(ManifestError):
        load(write_manifest(project, document))


# ------------------------------------------------------------- URL form

def remote_doc() -> dict:
    return yaml.safe_load((EXAMPLES / "remote" / "gamecomposer.yml").read_text(encoding="utf-8"))


SOURCE_SETTERS = {
    "emulator": lambda s, v: s["emulator"].__setitem__("source", v),
    "game": lambda s, v: s["game"].__setitem__("source", v),
    "profile": lambda s, v: s["controls"].__setitem__("profile", v),
    "mount": lambda s, v: s["storage"].__setitem__("mounts", [{"source": v, "target": "/opt/m"}]),
}


@pytest.mark.parametrize("kind", [*SOURCE_SETTERS, "template"])
def test_url_without_sha256_is_rejected(kind):
    document = remote_doc()
    source = {"url": "https://example.test/file.bin", "maxBytes": 10}
    if kind == "template":
        document["template"] = source
    else:
        SOURCE_SETTERS[kind](document["services"]["nes"], source)
    with pytest.raises(ManifestError, match="sha256"):
        validate_document(document)


@pytest.mark.parametrize("kind", [*SOURCE_SETTERS, "template"])
@pytest.mark.parametrize("url", ["http://example.test/file.bin", "file:///etc/passwd",
                                 "ftp://example.test/file.bin", "https://user:pw@example.test/file.bin"])
def test_bad_url_schemes_are_rejected_for_every_kind(kind, url):
    document = remote_doc()
    source = {"url": url, "sha256": SHA, "maxBytes": 10}
    if kind == "template":
        document["template"] = source
    else:
        SOURCE_SETTERS[kind](document["services"]["nes"], source)
    with pytest.raises(ManifestError, match="HTTPS URL without embedded credentials"):
        validate_document(document)


@pytest.mark.parametrize("image", ["python:3.12-alpine@sha256:short", "python@md5:" + "a" * 32, "bad image"])
def test_malformed_image_digest_is_rejected(image):
    document = remote_doc()
    document["services"]["nes"]["environment"]["image"] = image
    with pytest.raises(ManifestError, match="environment.image"):
        validate_document(document)


def test_image_and_build_are_mutually_exclusive():
    document = remote_doc()
    document["services"]["nes"]["environment"]["build"] = "./image"
    with pytest.raises(ManifestError):
        validate_document(document)


@pytest.mark.parametrize("target", ["/gamecomposer/game/x", "/gamecomposer/saves", "relative/x", "/opt/../etc/x"])
def test_reserved_or_unsafe_mount_targets_are_rejected(target):
    document = remote_doc()
    document["services"]["nes"]["storage"]["mounts"][0]["target"] = target
    with pytest.raises(ManifestError, match="target"):
        validate_document(document)


def test_registry_template_id_is_validated():
    document = remote_doc()
    document["template"] = {"id": "Not An Id"}
    with pytest.raises(ManifestError, match="template"):
        validate_document(document)


def test_legacy_manifests_still_load():
    for manifest in (REPO / "examples" / "nes" / "gamecomposer.yml", REPO / "examples" / "snes" / "gamecomposer.yml"):
        assert load(manifest)["apiVersion"] == "gamecomposer.dev/v0.2"


# -------------------------------------------------------- kitty up path

class FakeResponse(io.BytesIO):
    def __init__(self, data: bytes, url: str):
        super().__init__(data)
        self._url = url

    def geturl(self):
        return self._url

    def __enter__(self):
        return self

    def __exit__(self, *_exc):
        return False


def test_url_download_is_verified_and_cached_content_addressed(monkeypatch, tmp_path):
    data = b"profile-bytes"
    calls = []

    def fake_urlopen(request, timeout=None):
        calls.append(request.full_url)
        return FakeResponse(data, request.full_url)

    monkeypatch.setattr(runtime.urllib.request, "urlopen", fake_urlopen)
    source = {"url": "https://example.test/pad.json", "sha256": sha(data), "maxBytes": 100}
    first = runtime._source_path(tmp_path, source, tmp_path / "cache")
    second = runtime._source_path(tmp_path, source, tmp_path / "cache")
    assert first == second == tmp_path / "cache" / sha(data) / "pad.json"
    assert len(calls) == 1  # the second call is a verified cache hit


def test_url_download_sha256_mismatch_is_a_clear_error(monkeypatch, tmp_path):
    monkeypatch.setattr(runtime.urllib.request, "urlopen",
                        lambda request, timeout=None: FakeResponse(b"tampered", request.full_url))
    source = {"url": "https://example.test/pad.json", "sha256": SHA, "maxBytes": 100}
    with pytest.raises(RuntimeError, match=r"SHA-256 mismatch for https://example.test/pad.json: expected a{64}"):
        runtime._source_path(tmp_path, source, tmp_path / "cache")
    assert not (tmp_path / "cache" / SHA / "pad.json").exists()


def test_redirect_to_plain_http_is_rejected(monkeypatch, tmp_path):
    monkeypatch.setattr(runtime.urllib.request, "urlopen",
                        lambda request, timeout=None: FakeResponse(b"x", "http://evil.test/pad.json"))
    source = {"url": "https://example.test/pad.json", "sha256": sha(b"x"), "maxBytes": 100}
    with pytest.raises(RuntimeError, match="redirect must remain HTTPS"):
        runtime._source_path(tmp_path, source, tmp_path / "cache")


def _run_args(monkeypatch, manifest: Path, tmp_path: Path) -> list[str]:
    project = load(manifest)
    service = project["services"]["nes"]
    commands = []
    info = {"NetworkSettings": {"Ports": {"8080/tcp": [{"HostPort": "43210"}]}},
            "Config": {"Labels": {}}, "State": {"Status": "running"}}
    inspections = iter((None, info))
    monkeypatch.setattr(runtime, "_inspect", lambda *_args: next(inspections))
    monkeypatch.setattr(runtime, "_build_if_needed", lambda _b, _r, _p, _n, env: env.get("image") or "built")
    monkeypatch.setattr(runtime, "_wait_for_player", lambda *_args: None)

    def fake_run(_base, *args, **_kwargs):
        commands.append(args)
        return subprocess.CompletedProcess(args, 0, "", "")

    monkeypatch.setattr(runtime, "_run", fake_run)
    runtime._run_service(("kiri",), manifest.parent, tmp_path / "cache", "p", "nes", service)
    return list(next(args for args in commands if args[0] == "run"))


def test_up_mounts_local_profile_and_mounts(project, monkeypatch, tmp_path):
    args = _run_args(monkeypatch, project / "gamecomposer.yml", tmp_path)
    mounts = [args[i + 1] for i, value in enumerate(args[:-1]) if value == "--mount"]
    assert any("controller/nes-pad.json" in m and "dst=/gamecomposer/controller/nes-pad.json" in m for m in mounts)
    assert any("extras/README.txt" in m and "dst=/opt/extras/README.txt" in m and "readonly" in m for m in mounts)
    assert "GAMECOMPOSER_CONTROLLER_PROFILE=/gamecomposer/controller/nes-pad.json" in args


def test_up_uses_cached_url_sources_and_the_pinned_image(monkeypatch, tmp_path):
    folder = tmp_path / "remote"
    shutil.copytree(EXAMPLES / "remote", folder)
    document = load(folder / "gamecomposer.yml")
    cache = tmp_path / "cache"
    for source in (document["services"]["nes"]["controls"]["profile"],
                   *(m["source"] for m in document["services"]["nes"]["storage"]["mounts"]),
                   document["services"]["nes"]["emulator"]["source"], document["services"]["nes"]["game"]["source"]):
        # Pre-seed the content-addressed cache so no network is needed; the
        # runtime re-hashes each file before it trusts the cache entry.
        name = source["url"].rsplit("/", 1)[1]
        target = cache / source["sha256"] / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(b"seed")
        monkeypatch.setattr(runtime, "_cache_hit", lambda destination, digest: destination.is_file())
    args = _run_args(monkeypatch, folder / "gamecomposer.yml", tmp_path)
    image_index = args.index("python:3.12-alpine@sha256:c5ba3deef00c7758561a0f03c26f44f10589263d40e732b8748e0d1f38f6dd89")
    assert image_index > 0
    mounts = [args[i + 1] for i, value in enumerate(args[:-1]) if value == "--mount"]
    assert any("dst=/opt/player/serve.py" in m and "readonly" in m for m in mounts)
    assert any("dst=/gamecomposer/controller/layout.svg" in m for m in mounts)


def test_up_verifies_a_url_template_before_starting(monkeypatch, tmp_path):
    seen = []
    monkeypatch.setattr(runtime, "_source_path", lambda root, source, cache: seen.append(source["url"]))
    project = remote_doc()
    runtime._verify_template(copy.deepcopy(project), tmp_path, tmp_path / "cache")
    assert seen == [project["template"]["url"]]
