#!/usr/bin/env python3
"""Read-only verification of URL-based emulator and game source handling.

The only repository input is examples/snes/gamecomposer.yml.  Nothing under
examples/ is written: every download, cache file and temporary artifact goes
into a per-run TemporaryDirectory outside the repository.  No Kiri command is
invoked, so this checks source handling only, not playability.

Run from anywhere:  python3 tests/url-source/test_url_source.py
"""

from __future__ import annotations

import copy
import hashlib
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from gamecomposer import core, runtime  # noqa: E402

MANIFEST = REPO / "examples" / "snes" / "gamecomposer.yml"
TMP = Path(tempfile.mkdtemp(prefix="gc-url-source-"))

CHECKS: list[tuple[str, str, str]] = []


def short(path: Path) -> str:
    return str(path).replace(str(TMP), "<TMP>")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check(name: str, fn):
    try:
        detail = fn()
        status = "PASS"
    except Exception as exc:  # a failed check is evidence, not a crash
        detail = f"{type(exc).__name__}: {exc}"
        status = "FAIL"
    CHECKS.append((name, status, detail))
    print(f"[{status}] {name}: {detail}")


manifest_digest_before = sha256(MANIFEST)
document = core.load(MANIFEST)
service = document["services"]["snes"]
sources = {"emulator": service["emulator"]["source"], "game": service["game"]["source"]}

print(f"manifest={MANIFEST.relative_to(REPO)} sha256={manifest_digest_before}")
print(f"tmp={TMP} (outside repository)")
print("--- checks ---")


def check_source_shape():
    parts = []
    for label, source in sources.items():
        assert "path" not in source, f"{label} unexpectedly uses a local path"
        for field in ("url", "sha256", "maxBytes"):
            assert field in source, f"{label}.{field} missing after load"
        parts.append(
            f"{label}.url={source['url']} sha256={source['sha256']} maxBytes={source['maxBytes']}"
        )
    return " | ".join(parts)


check("manifest URL sources survive load/normalization", check_source_shape)


def check_normalize_idempotent():
    for label, source in sources.items():
        clone = copy.deepcopy(source)
        core._normalize_source(clone, REPO / "examples" / "snes", f"services.snes.{label}.source")
        assert clone == source, f"{label} source mutated by normalization"
    return "both emulator and game source dicts unchanged by core._normalize_source"


check("normalization is idempotent on URL sources", check_normalize_idempotent)


def make_cache(label: str) -> Path:
    path = TMP / "cache" / label
    path.mkdir(parents=True, exist_ok=True)
    return path


def expect_runtime_error(fn, fragment: str) -> str:
    try:
        fn()
    except runtime.RuntimeError_ as exc:
        message = str(exc)
        assert fragment in message, f"unexpected error: {message}"
        return message
    raise AssertionError(f"expected RuntimeError_ containing {fragment!r}")


# Positive downloads: exact URLs and digests from the read-only manifest.
resolved: dict[str, Path] = {}
for label, source in sources.items():
    def download(label=label, source=source):
        cache = make_cache("live-" + label)
        path = runtime._source_path(REPO / "examples" / "snes", source, cache)
        actual = sha256(path)
        assert actual == source["sha256"].lower(), f"digest mismatch: {actual}"
        assert path.parent.name == source["sha256"].lower(), f"wrong cache key: {path.parent.name}"
        assert path.name == source["url"].rsplit("/", 1)[-1], f"wrong cache filename: {path.name}"
        assert path.stat().st_size <= source["maxBytes"], "downloaded bytes exceed maxBytes"
        resolved[label] = path
        return (
            f"{short(path)} size={path.stat().st_size} sha256={actual} "
            f"(declared {source['sha256']}, maxBytes {source['maxBytes']})"
        )

    check(f"{label} URL downloaded, digest verified, content-addressed cache", download)


def check_cache_reuse():
    source = sources["emulator"]
    cache = make_cache("live-emulator")
    with patch.object(runtime.urllib.request, "urlopen", side_effect=AssertionError("network used")):
        path = runtime._source_path(REPO / "examples" / "snes", source, cache)
    assert path == resolved["emulator"], "cache miss returned a different path"
    return f"second call returned {short(path)} with zero urlopen calls"


check("cached asset is reused without network", check_cache_reuse)


def check_bad_digest():
    source = copy.deepcopy(sources["game"])
    source["sha256"] = "0" * 64
    return expect_runtime_error(
        lambda: runtime._source_path(REPO / "examples" / "snes", source, make_cache("bad-digest")),
        "SHA-256 mismatch",
    )


check("wrong declared digest is rejected", check_bad_digest)


def check_max_bytes():
    source = copy.deepcopy(sources["emulator"])
    source["sha256"] = "1" * 64
    source["maxBytes"] = 1
    return expect_runtime_error(
        lambda: runtime._source_path(REPO / "examples" / "snes", source, make_cache("max-bytes")),
        "exceeds declared maxBytes",
    )


check("maxBytes limit is enforced during download", check_max_bytes)


def check_mounts():
    out = []
    for label, target_dir in (("emulator", "/gamecomposer/emulator"), ("game", "/gamecomposer/game")):
        args, target = runtime._source_mount(
            REPO / "examples" / "snes", sources[label], make_cache("live-" + label), target_dir
        )
        assert len(args) == 2 and args[0] == "--mount", f"{label}: unexpected mount args {args}"
        spec = args[1]
        assert ",readonly" in spec, f"{label}: mount is not read-only: {spec}"
        assert spec.startswith("type=bind,src="), f"{label}: not a bind mount: {spec}"
        assert spec.endswith(f",dst={target},readonly"), f"{label}: unexpected target: {spec}"
        out.append(f"{label} {spec.replace(str(TMP), '<TMP>')}")
    return " | ".join(out)


check("URL assets are mounted read-only at expected targets", check_mounts)


def check_reject_http():
    source = copy.deepcopy(sources["emulator"])
    source["url"] = "http://cdn.emulatorjs.org/4.2.3/data/loader.js"
    try:
        core._normalize_source(source, REPO / "examples" / "snes", "services.snes.emulator.source")
    except core.ManifestError as exc:
        return str(exc)
    raise AssertionError("plain HTTP URL was accepted")


check("plain HTTP URL is rejected", check_reject_http)


def check_reject_credentials():
    source = copy.deepcopy(sources["game"])
    source["url"] = source["url"].replace("https://", "https://user:pass@")
    try:
        core._normalize_source(source, REPO / "examples" / "snes", "services.snes.game.source")
    except core.ManifestError as exc:
        return str(exc)
    raise AssertionError("URL with embedded credentials was accepted")


check("embedded credentials in URL are rejected", check_reject_credentials)


def check_reject_missing_digest():
    source = copy.deepcopy(sources["emulator"])
    source.pop("sha256")
    try:
        core._normalize_source(source, REPO / "examples" / "snes", "services.snes.emulator.source")
    except core.ManifestError as exc:
        return str(exc)
    raise AssertionError("URL source without sha256 was accepted")


check("URL source without sha256 is rejected", check_reject_missing_digest)


def check_manifest_unchanged():
    after = sha256(MANIFEST)
    assert after == manifest_digest_before, "examples/snes manifest changed during verification"
    return f"before={manifest_digest_before} after={after}"


check("examples/snes manifest unchanged (read-only)", check_manifest_unchanged)

passed = sum(1 for _, status, _ in CHECKS if status == "PASS")
print(f"--- result: {passed}/{len(CHECKS)} checks passed ---")
sys.exit(0 if passed == len(CHECKS) else 1)
