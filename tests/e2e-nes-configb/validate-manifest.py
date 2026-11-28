"""Validate the CONFIG B manifest before anything is served.

Every `source.path` is resolved relative to the manifest file's own directory.
Each resolved file must exist, be a regular file inside the repo, and match its
pinned sha256 and byte size. No URL source is allowed and no download is done.

Writes tests/e2e-nes-configb/artifacts/manifest-validation.json. Only
repo-relative paths are recorded; no absolute or temp paths are written.
"""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

import yaml

REPO = Path(__file__).resolve().parents[2]
MANIFEST = REPO / 'examples' / 'nes' / 'evidence-configb' / 'config-b.manifest.yml'
ART = REPO / 'tests' / 'e2e-nes-configb' / 'artifacts'

EXPECTED_RESOLVED = {
    'emulator': 'examples/nes/image/jsnes.min.js',
    'game': 'examples/nes/evidence-real/table_tennis_v1.0.nes',
}
REAL_GAME_SHA = '05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3'
REAL_GAME_BYTES = 40976


def now():
    return datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z')


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def repo_rel(path):
    """Never emit an absolute path into a committed artifact."""
    try:
        return str(Path(path).resolve().relative_to(REPO))
    except ValueError:
        return '<outside-repo>'


def main():
    started = now()
    ART.mkdir(parents=True, exist_ok=True)
    raw = MANIFEST.read_bytes()
    doc = yaml.safe_load(raw.decode('utf-8'))
    manifest_dir = MANIFEST.parent
    sources = doc['services']['nes']

    result = {
        'startedAt': started,
        'finishedAt': None,
        'manifest': repo_rel(MANIFEST),
        'manifestSha256': hashlib.sha256(raw).hexdigest(),
        'manifestBytes': len(raw),
        'pathResolution': "source.path resolved relative to the manifest file's own directory",
        'networkUsed': False,
        'sources': {},
        'passed': False,
    }

    all_ok = True
    for role in ('emulator', 'game'):
        src = sources[role]['source']
        declared = src['path']
        pin_sha = src['sha256']
        pin_bytes = src['bytes']
        has_url = 'url' in src
        resolved = (manifest_dir / declared).resolve()
        rel = repo_rel(resolved)
        inside = rel != '<outside-repo>'
        exists = resolved.is_file()
        actual_bytes = resolved.stat().st_size if exists else None
        actual_sha = digest(resolved) if exists else None
        sha_ok = exists and actual_sha == pin_sha
        bytes_ok = exists and actual_bytes == pin_bytes
        identity_ok = rel == EXPECTED_RESOLVED[role]
        valid = (not has_url) and inside and exists and sha_ok and bytes_ok and identity_ok
        result['sources'][role] = {
            'declaredPath': declared,
            'resolvedRepoRelativePath': rel,
            'insideRepo': inside,
            'existsRegularFile': exists,
            'pinnedSha256': pin_sha,
            'actualSha256': actual_sha,
            'sha256Match': sha_ok,
            'pinnedBytes': pin_bytes,
            'actualBytes': actual_bytes,
            'bytesMatch': bytes_ok,
            'matchesExpectedCommittedBlob': identity_ok,
            'hasUrlSource': has_url,
            'valid': valid,
        }
        all_ok = all_ok and valid

    # Independent re-hash of the real game from disk, recorded as required.
    rom = REPO / EXPECTED_RESOLVED['game']
    rom_sha = digest(rom)
    rom_bytes = rom.stat().st_size
    result['romRehash'] = {
        'path': repo_rel(rom),
        'bytes': rom_bytes,
        'sha256': rom_sha,
        'matchesManifestGamePin': rom_sha == result['sources']['game']['pinnedSha256']
        and rom_bytes == result['sources']['game']['pinnedBytes'],
        'matchesKnownRealGame': rom_sha == REAL_GAME_SHA and rom_bytes == REAL_GAME_BYTES,
        'method': 'independent hashlib.sha256 over full on-disk file bytes',
    }
    all_ok = all_ok and result['romRehash']['matchesKnownRealGame']

    result['finishedAt'] = now()
    result['passed'] = all_ok
    result['verdict'] = 'PASS' if all_ok else 'FAIL'
    (ART / 'manifest-validation.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps({
        'verdict': result['verdict'],
        'sources': {k: v['resolvedRepoRelativePath'] for k, v in result['sources'].items()},
        'romRehash': result['romRehash'],
        'artifact': repo_rel(ART / 'manifest-validation.json'),
    }, indent=2))
    if not all_ok:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
