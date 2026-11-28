#!/usr/bin/env python3
"""Offline verification of Config A (URL + SHA-256) from committed artifacts.

Everything read by this harness comes from pinned git blobs at BASE, never from
the live network.  A global guard blocks every real subprocess (so no Kiri can
be started) and every real urlopen (so no network can be used); the only
urlopen calls are fakes that replay bytes from a committed git blob.

Run:  tests/url-swarm/run.sh
"""

from __future__ import annotations

import copy
import hashlib
import io
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from gamecomposer import core, runtime  # noqa: E402

# Revision that holds the committed Config A artifacts (H5 commit).
BASE = "931906ad705de35801c004e9d7ec0f31d98f0e8d"

# Digests recorded in docs/FINAL-EVIDENCE-MATRIX.md (E08/E09/E10/E12).
EXPECTED_BLOBS = {
    "examples/snes/gamecomposer.yml": "c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2",
    "examples/nes/gamecomposer.yml": "3bd9ddc5bc364b7f8f585dc328a45f58ecbb047a3a9de73aca9bf86a95e67b32",
    "specs/game-compose.schema.json": "20a859b9057b0718e127c7ff9b84258b8aaf7dc5ed996064be8abb740a271d86",
    "tests/url-source/EVIDENCE.md": "55e8023211f012e1f3eda2f35d3588cafcec73b388c42313ad57981be78fe00a",
    "examples/nes/green.nes": "ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33",
}

CHECKS: list[tuple[str, str, str]] = []


def check(name: str, fn) -> None:
    try:
        detail = fn()
        status = "PASS"
    except Exception as exc:
        detail = f"{type(exc).__name__}: {exc}"
        status = "FAIL"
    CHECKS.append((name, status, detail))
    print(f"[{status}] {name}: {detail}")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def blob(path: str) -> bytes:
    """Read a pinned committed artifact; the only subprocess used by this harness."""
    result = subprocess.run(
        ["git", "show", f"{BASE}:{path}"],
        capture_output=True, check=True,
    )
    return result.stdout


def working_digest(path: str) -> str:
    return sha256_bytes((REPO / path).read_bytes())


# Temp artifacts stay inside the owned tests/url-swarm/ directory and are
# removed on exit, so the repository is left with no new untracked files here.
TMP = tempfile.TemporaryDirectory(prefix=".verify-", dir=Path(__file__).resolve().parent)
TMPDIR = Path(TMP.name)

print("Config A (URL + SHA-256) offline verification from committed artifacts")
print(f"base={BASE} (pinned git revision)")
print(f"tmp={TMPDIR} (inside tests/url-swarm, removed on exit)")
print(f"python={sys.version.split()[0]}")
print("guards: real subprocess blocked (no Kiri); real urlopen blocked (no network)")
print("--- checks ---")


# Hard guards: allow only `git show` from this harness; block every other
# subprocess (including any Kiri invocation) and all real network access.
_real_run = subprocess.run


def guarded_run(*args, **kwargs):
    argv = args[0] if args else kwargs.get("args")
    name = Path(str(argv[0])).name if argv else ""
    if name == "git" and len(argv) > 1 and argv[1] == "show":
        return _real_run(*args, **kwargs)
    raise AssertionError(f"forbidden subprocess invocation: {argv!r}")


class FakeResponse:
    """In-memory stand-in for urlopen; replays bytes from a committed blob."""

    def __init__(self, data: bytes):
        self._stream = io.BytesIO(data)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self._stream.close()
        return False

    def read(self, size: int = -1) -> bytes:
        return self._stream.read(size)


with patch.object(runtime.subprocess, "run", guarded_run), \
     patch.object(runtime.urllib.request, "urlopen", side_effect=AssertionError("real network access attempted")):

    # C1 -- committed artifacts are present and byte-identical to the digests
    # recorded in the evidence ledger; working tree matches the committed blob.
    blobs = {path: blob(path) for path in EXPECTED_BLOBS}

    def check_committed_blobs():
        rows = []
        for path, expected in EXPECTED_BLOBS.items():
            actual = sha256_bytes(blobs[path])
            assert actual == expected, f"{path}: {actual} != {expected}"
            assert working_digest(path) == expected, f"{path}: working tree differs from {BASE}"
            rows.append(f"{path}={actual}")
        return " | ".join(rows)

    check("committed artifacts match pinned digests (working tree read-only)", check_committed_blobs)

    # C2 -- Config A declarations in both committed manifests.
    import yaml

    documents = {
        name: yaml.safe_load(blobs[path].decode("utf-8"))
        for name, path in (("snes", "examples/snes/gamecomposer.yml"), ("nes", "examples/nes/gamecomposer.yml"))
    }
    sources: dict[str, dict] = {}
    for name, document in documents.items():
        service = document["services"][name]
        sources[f"{name}.emulator"] = service["emulator"]["source"]
        sources[f"{name}.game"] = service["game"]["source"]

    def check_source_shape():
        rows = []
        for label, source in sources.items():
            assert "path" not in source, f"{label}: local path present"
            assert set(source) == {"url", "sha256", "maxBytes"}, f"{label}: unexpected keys {set(source)}"
            assert source["url"].startswith("https://"), f"{label}: not HTTPS"
            assert re.fullmatch(r"[0-9a-fA-F]{64}", source["sha256"]), f"{label}: bad sha256"
            assert isinstance(source["maxBytes"], int) and source["maxBytes"] > 0, f"{label}: bad maxBytes"
            rows.append(f"{label}.sha256={source['sha256']}")
        return " | ".join(rows)

    check("both committed manifests declare URL+sha256+maxBytes and no path", check_source_shape)

    # C3 -- the committed schema makes URL sources carry sha256 and be HTTPS.
    schema = json.loads(blobs["specs/game-compose.schema.json"].decode("utf-8"))

    def check_schema():
        branches = schema["$defs"]["source"]["oneOf"]
        assert len(branches) == 2, f"unexpected source branches: {len(branches)}"
        local = next(b for b in branches if "path" in b.get("required", []))
        url = next(b for b in branches if "sha256" in b.get("required", []))
        assert "url" not in local["properties"] and "sha256" not in local["properties"]
        assert "path" not in url["properties"]
        assert url["properties"]["url"]["pattern"] == "^https://"
        assert url["properties"]["sha256"]["pattern"] == "^[a-fA-F0-9]{64}$"
        assert "sha256" in url["required"] and "url" in url["required"]
        try:
            import jsonschema
        except ImportError:
            return "structural assertions pass; jsonschema unavailable (full validation skipped)"
        for name, document in documents.items():
            jsonschema.Draft202012Validator.check_schema(schema)
            errors = list(jsonschema.Draft202012Validator(schema).iter_errors(document))
            assert not errors, f"{name}: " + "; ".join(e.message for e in errors)
        return "oneOf(path | url+sha256); url ^https://; sha256 64-hex; both manifests validate"

    check("committed schema enforces URL+sha256 (oneOf path)", check_schema)

    # C4 -- real normalizer accepts, is idempotent, and fails closed.
    def check_normalize_idempotent():
        for label, source in sources.items():
            clone = copy.deepcopy(source)
            core._normalize_source(clone, TMPDIR, f"services.{label}.source")
            assert clone == source, f"{label}: normalization mutated the source"
        return "4/4 declared sources accepted and unchanged by core._normalize_source"

    check("Config A sources survive core._normalize_source idempotently", check_normalize_idempotent)

    def check_reject_http():
        source = copy.deepcopy(sources["snes.emulator"])
        source["url"] = source["url"].replace("https://", "http://")
        try:
            core._normalize_source(source, TMPDIR, "services.snes.emulator.source")
        except core.ManifestError as exc:
            assert "must be an HTTPS URL" in str(exc), str(exc)
            return str(exc)
        raise AssertionError("plain HTTP was accepted")

    check("plain HTTP rejected by real normalizer", check_reject_http)

    def check_reject_credentials():
        source = copy.deepcopy(sources["nes.game"])
        source["url"] = source["url"].replace("https://", "https://user:pass@")
        try:
            core._normalize_source(source, TMPDIR, "services.nes.game.source")
        except core.ManifestError as exc:
            assert "without embedded credentials" in str(exc), str(exc)
            return str(exc)
        raise AssertionError("embedded credentials were accepted")

    check("embedded credentials rejected by real normalizer", check_reject_credentials)

    def check_reject_missing_digest():
        source = copy.deepcopy(sources["snes.game"])
        source.pop("sha256")
        try:
            core._normalize_source(source, TMPDIR, "services.snes.game.source")
        except core.ManifestError as exc:
            assert "sha256 is required for URL sources" in str(exc), str(exc)
            return str(exc)
        raise AssertionError("URL source without sha256 was accepted")

    check("missing sha256 rejected by real normalizer", check_reject_missing_digest)

    # C5 -- real _source_path digest verification, driven only by bytes from
    # the committed green.nes blob replayed through a fake urlopen.
    fixture = blobs["examples/nes/green.nes"]
    fixture_digest = sha256_bytes(fixture)
    offline_source = {
        "url": "https://assets.invalid/offline/green.nes",
        "sha256": fixture_digest,
        "maxBytes": 65536,
    }
    calls = {"count": 0}

    def fake_urlopen(request, timeout=None):
        calls["count"] += 1
        assert request.full_url == offline_source["url"], request.full_url
        return FakeResponse(fixture)

    good_cache = TMPDIR / "cache-good"

    def check_digest_and_cache():
        with patch.object(runtime.urllib.request, "urlopen", side_effect=fake_urlopen):
            path = runtime._source_path(REPO / "examples" / "nes", offline_source, good_cache)
        expected = good_cache / fixture_digest / "green.nes"
        assert path == expected, f"wrong cache key/path: {path}"
        assert runtime._sha256(path) == fixture_digest, "cached bytes do not hash to declared digest"
        assert path.stat().st_size == len(fixture), "wrong cached size"
        assert calls["count"] == 1, f"unexpected urlopen count: {calls['count']}"
        return f"{path.relative_to(TMPDIR)} size={len(fixture)} sha256={fixture_digest} urlopen_calls={calls['count']}"

    check("real _source_path verifies SHA-256 into content-addressed cache", check_digest_and_cache)

    def check_cache_reuse():
        with patch.object(runtime.urllib.request, "urlopen", side_effect=AssertionError("network used")) as mocked:
            path = runtime._source_path(REPO / "examples" / "nes", offline_source, good_cache)
        assert path == good_cache / fixture_digest / "green.nes", "cache miss"
        assert not mocked.called, "network was used for a cached asset"
        return f"reused {path.relative_to(TMPDIR)} with zero urlopen calls"

    check("cached asset reused without network", check_cache_reuse)

    def check_bad_digest():
        source = dict(offline_source, sha256="0" * 64)
        with patch.object(runtime.urllib.request, "urlopen", side_effect=fake_urlopen):
            try:
                runtime._source_path(REPO / "examples" / "nes", source, TMPDIR / "cache-bad-digest")
            except runtime.RuntimeError_ as exc:
                assert "SHA-256 mismatch" in str(exc), str(exc)
                return str(exc)
        raise AssertionError("wrong digest was accepted")

    check("wrong declared digest rejected by real _source_path", check_bad_digest)

    def check_max_bytes():
        source = dict(offline_source, sha256="1" * 64, maxBytes=1)
        with patch.object(runtime.urllib.request, "urlopen", side_effect=fake_urlopen):
            try:
                runtime._source_path(REPO / "examples" / "nes", source, TMPDIR / "cache-max-bytes")
            except runtime.RuntimeError_ as exc:
                assert "exceeds declared maxBytes" in str(exc), str(exc)
                return str(exc)
        raise AssertionError("maxBytes was not enforced")

    check("maxBytes enforced by real _source_path", check_max_bytes)

    # C6 -- real mount builder; no Kiri is invoked.
    def check_mounts():
        args, target = runtime._source_mount(
            REPO / "examples" / "nes", offline_source, good_cache, "/gamecomposer/emulator"
        )
        assert args[0] == "--mount", args
        assert args[1].startswith("type=bind,src="), args[1]
        assert args[1].endswith(f",dst={target},readonly"), args[1]
        assert target == "/gamecomposer/emulator/green.nes", target
        short = str(args[1]).replace(str(TMPDIR), "<TMP>")
        return short

    check("URL asset mounted read-only by real _source_mount", check_mounts)

    # C7 -- tie the committed declarations to the already-recorded live run
    # without making any network request.
    def check_h5_evidence():
        evidence = blobs["tests/url-source/EVIDENCE.md"].decode("utf-8")
        needles = [
            sources["snes.emulator"]["sha256"],
            sources["snes.game"]["sha256"],
            EXPECTED_BLOBS["examples/snes/gamecomposer.yml"],
        ]
        missing = [n for n in needles if n not in evidence]
        assert not missing, f"not recorded in committed EVIDENCE.md: {missing}"
        return f"{len(needles)}/3 declared SNES digests appear in committed H5 EVIDENCE.md (no refetch)"

    check("Config A declarations match committed H5 live-run evidence", check_h5_evidence)

    # C8 -- prove the guards were effective.
    def check_guards():
        assert calls["count"] == 3, f"fake urlopen call count unexpected: {calls['count']}"
        return "subprocess guard=active (only git show); urlopen guard=active (3 replayed fakes, 0 real)"

    check("no Kiri subprocess and no network call occurred", check_guards)

TMP.cleanup()

passed = sum(1 for _, status, _ in CHECKS if status == "PASS")
print(f"--- result: {passed}/{len(CHECKS)} checks passed ---")
sys.exit(0 if passed == len(CHECKS) else 1)
