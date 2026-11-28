#!/usr/bin/env python3
"""Verify URL-based source handling against examples/snes without modifying it.

The manifest is opened read-only. All downloads are written to a caller-supplied
cache directory outside examples/, so no Kiri session is needed and no cache,
save, or writable directory is created beside the example manifest.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT))

from gamecomposer import api, core, runtime  # noqa: E402


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fail(message: str) -> None:
    raise AssertionError(message)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", default="examples/snes/gamecomposer.yml")
    parser.add_argument("--cache-dir", required=True, help="download cache outside examples/")
    parser.add_argument("--json-out", help="write structured evidence here")
    args = parser.parse_args()

    manifest = Path(args.manifest).resolve(strict=True)
    cache = Path(args.cache_dir).resolve()
    cache.mkdir(parents=True, exist_ok=True)
    root = manifest.parent
    before = sha256_file(manifest)
    size_before = manifest.stat().st_size
    print(f"[manifest] path={manifest.relative_to(REPO_ROOT)} sha256={before} bytes={size_before}")

    project = core.load(manifest)
    service = project["services"]["snes"]
    sources = {"emulator": service["emulator"]["source"], "game": service["game"]["source"]}
    for label, source in sources.items():
        if set(source) != {"url", "sha256", "maxBytes"}:
            fail(f"{label}.source has unexpected keys: {sorted(source)}")
        if not source["url"].startswith("https://"):
            fail(f"{label}.source.url is not HTTPS: {source['url']}")
        if len(source["sha256"]) != 64:
            fail(f"{label}.source.sha256 is not 64 hex characters")
        print(
            f"[load] {label}.source.url={source['url']} "
            f"sha256={source['sha256']} maxBytes={source['maxBytes']}"
        )

    config = json.loads(api.execute(manifest, "config"))
    config_sources = config["services"]["snes"]
    for label, source in sources.items():
        part = config_sources["emulator"]["source"] if label == "emulator" else config_sources["game"]["source"]
        if part != source:
            fail(f"config changed {label}.source: {part!r}")
    print("[config] exit=0 sources_preserved=2 downloads=0")

    results: dict[str, dict] = {}
    for label, source in sources.items():
        path = runtime._source_path(root, source, cache)
        actual = sha256_file(path)
        byte_count = path.stat().st_size
        if actual != source["sha256"].lower():
            fail(f"{label} digest mismatch: expected {source['sha256']}, got {actual}")
        if byte_count > source["maxBytes"]:
            fail(f"{label} exceeds maxBytes: {byte_count} > {source['maxBytes']}")
        expected_path = cache / source["sha256"].lower() / (source["url"].rsplit("/", 1)[-1])
        if path != expected_path:
            fail(f"{label} unexpected content-addressed path: {path} != {expected_path}")
        print(
            f"[download] {label} sha256={actual} bytes={byte_count} "
            f"maxBytes={source['maxBytes']} cache_path={path.relative_to(cache)}"
        )
        results[label] = {
            "url": source["url"],
            "sha256": actual,
            "bytes": byte_count,
            "maxBytes": source["maxBytes"],
            "cache_path": str(path.relative_to(cache)),
        }

        original_urlopen = runtime.urllib.request.urlopen

        def blocked(*_a, **_k):
            fail("network access attempted on cache hit")

        runtime.urllib.request.urlopen = blocked
        try:
            again = runtime._source_path(root, source, cache)
        finally:
            runtime.urllib.request.urlopen = original_urlopen
        if again != path:
            fail(f"{label} cache hit returned a different path: {again} != {path}")
        print(f"[cache-hit] {label} cache_path={again.relative_to(cache)} network_access=blocked")
        results[label]["cache_hit_verified"] = True

        mounts, target = runtime._source_mount(root, source, cache, f"/gamecomposer/{label}")
        if len(mounts) != 2 or mounts[0] != "--mount" or not mounts[1].endswith(",readonly"):
            fail(f"{label} source is not mounted read-only: {mounts}")
        print(f"[mount] {label} target={target} args={mounts[1]}")
        results[label]["mount_target"] = target
        results[label]["mount_args"] = mounts[1]

    negatives: list[str] = []

    wrong = dict(sources["game"])
    wrong["sha256"] = "0" * 64
    wrong_cache = cache / "negative" / "digest"
    try:
        runtime._source_path(root, wrong, wrong_cache)
        fail("wrong digest was accepted")
    except runtime.RuntimeError_ as exc:
        message = str(exc)
        expected = (
            f"SHA-256 mismatch for {wrong['url']}: "
            f"expected {'0' * 64}, got {sources['game']['sha256']}"
        )
        if message != expected:
            fail(f"unexpected digest error: {message!r} != {expected!r}")
        negatives.append(message)
        print(f"[negative] wrong-digest exit=error message={message}")

    too_small = dict(sources["emulator"])
    too_small["maxBytes"] = 1
    small_cache = cache / "negative" / "maxbytes"
    try:
        runtime._source_path(root, too_small, small_cache)
        fail("maxBytes=1 was accepted")
    except runtime.RuntimeError_ as exc:
        message = str(exc)
        if message != "download exceeds declared maxBytes (1)":
            fail(f"unexpected maxBytes error: {message!r}")
        negatives.append(message)
        print(f"[negative] maxBytes exit=error message={message}")

    digest = sources["emulator"]["sha256"]
    for invalid, expected in (
        ({"url": "http://cdn.emulatorjs.org/4.2.3/data/loader.js", "sha256": digest},
         "emulator.source.url must be an HTTPS URL without embedded credentials"),
        ({"url": "https://user:pass@cdn.emulatorjs.org/4.2.3/data/loader.js", "sha256": digest},
         "emulator.source.url must be an HTTPS URL without embedded credentials"),
        ({"url": "https://cdn.emulatorjs.org/4.2.3/data/loader.js"},
         "emulator.source.sha256 is required for URL sources"),
    ):
        try:
            core._normalize_source(dict(invalid), root, "emulator.source")
            fail(f"invalid source was accepted: {invalid}")
        except core.ManifestError as exc:
            message = str(exc)
            if message != expected:
                fail(f"unexpected validation error: {message!r} != {expected!r}")
            negatives.append(message)
            print(f"[negative] normalize exit=error message={message}")

    after = sha256_file(manifest)
    if after != before:
        fail(f"manifest changed during verification: {before} -> {after}")
    if (root / ".gamecomposer").exists():
        fail("verification created examples/snes/.gamecomposer")
    print(f"[read-only] manifest_sha256={after} unchanged=true example_cache_created=false")

    evidence = {
        "manifest": str(manifest.relative_to(REPO_ROOT)),
        "manifest_sha256_before": before,
        "manifest_sha256_after": after,
        "manifest_bytes": size_before,
        "sources": results,
        "negative_errors": negatives,
        "verdict": "PASS",
    }
    if args.json_out:
        out = Path(args.json_out).resolve()
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(evidence, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        print(f"[evidence] json={out}")
    print("[verdict] PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
