# URL-source verification report

**Verdict: PASS.** Full verbatim command/response transcript:
[`evidence/transcript.log`](evidence/transcript.log) (129 lines). The
`examples/snes` manifest was read only; downloads and cache were placed in a
temporary work directory that `run.sh` deletes on exit. No Kiri session was
started, and nothing was pushed, merged, or deployed.

## Environment

- Repository worktree: `/Users/mac/orca/workspaces/game-composer/gc3-hy4-url`, branch `EnzoVezzaro/gc3-hy4-url`.
- Python 3.14.7 from an isolated venv outside the repo; PyYAML 6.0.3, jsonschema 4.26.0.
- Manifest under test: `examples/snes/gamecomposer.yml`, SHA-256
  `c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2`, 1424 bytes.

## Exact commands and responses

Runner invoked from the repository root:

```sh
URLSOURCE_PYTHON=/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/urlsource-venv/bin/python tests/url-source/run-independent-report.sh
```

It emitted `VERDICT=PASS` and exit 0. Its commands and their exact key responses:

```text
$ /private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/urlsource-venv/bin/python --version
Python 3.14.7
EXIT=0

$ git status --short -- examples/snes
EXIT=0

$ shasum -a 256 examples/snes/gamecomposer.yml
c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2  examples/snes/gamecomposer.yml
EXIT=0

$ env PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=/Users/mac/orca/workspaces/game-composer/gc3-hy4-url /private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/urlsource-venv/bin/python -m gamecomposer.cli --file examples/snes/gamecomposer.yml config
EXIT=0
```

The `config` JSON (full output in the transcript) preserved both URL sources
verbatim: emulator
`url=https://cdn.emulatorjs.org/4.2.3/data/loader.js sha256=69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2 maxBytes=1048576`
and game
`url=https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc sha256=f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad maxBytes=1048576`.

```text
$ env PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=/Users/mac/orca/workspaces/game-composer/gc3-hy4-url /private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/urlsource-venv/bin/python tests/url-source/verify_url_source.py --manifest examples/snes/gamecomposer.yml --cache-dir /var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T//gc-urlsource.VonrO9/cache --json-out /var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T//gc-urlsource.VonrO9/results.json
[manifest] path=examples/snes/gamecomposer.yml sha256=c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2 bytes=1424
[load] emulator.source.url=https://cdn.emulatorjs.org/4.2.3/data/loader.js sha256=69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2 maxBytes=1048576
[load] game.source.url=https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc sha256=f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad maxBytes=1048576
[config] exit=0 sources_preserved=2 downloads=0
[download] emulator sha256=69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2 bytes=7594 maxBytes=1048576 cache_path=69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2/loader.js
[cache-hit] emulator cache_path=69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2/loader.js network_access=blocked
[mount] emulator target=/gamecomposer/emulator/loader.js args=type=bind,src=/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/gc-urlsource.VonrO9/cache/69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2/loader.js,dst=/gamecomposer/emulator/loader.js,readonly
[download] game sha256=f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad bytes=262144 maxBytes=1048576 cache_path=f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad/pocket-bugs.sfc
[cache-hit] game cache_path=f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad/pocket-bugs.sfc network_access=blocked
[mount] game target=/gamecomposer/game/pocket-bugs.sfc args=type=bind,src=/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/gc-urlsource.VonrO9/cache/f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad/pocket-bugs.sfc,dst=/gamecomposer/game/pocket-bugs.sfc,readonly
[negative] wrong-digest exit=error message=SHA-256 mismatch for https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc: expected 0000000000000000000000000000000000000000000000000000000000000000, got f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad
[negative] maxBytes exit=error message=download exceeds declared maxBytes (1)
[negative] normalize exit=error message=emulator.source.url must be an HTTPS URL without embedded credentials
[negative] normalize exit=error message=emulator.source.url must be an HTTPS URL without embedded credentials
[negative] normalize exit=error message=emulator.source.sha256 is required for URL sources
[read-only] manifest_sha256=c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2 unchanged=true example_cache_created=false
[evidence] json=/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/gc-urlsource.VonrO9/results.json
[verdict] PASS
EXIT=0

$ git status --short -- examples/snes
EXIT=0

$ shasum -a 256 examples/snes/gamecomposer.yml
c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2  examples/snes/gamecomposer.yml
EXIT=0

$ git status --short
?? tests/url-source/
EXIT=0

VERDICT=PASS
```

## Findings

- Both declared HTTPS sources downloaded successfully and matched their pinned
  digests: loader.js 7594 bytes, ROM 262144 bytes, both under `maxBytes: 1048576`.
- The content-addressed cache reuse path worked with network access blocked, and
  both mounts were emitted with `,readonly`.
- Rejection paths produced exact errors for a wrong digest, a 1-byte `maxBytes`,
  a plain-HTTP URL, embedded credentials, and a missing `sha256`.
- The example manifest's SHA-256 is identical before and after; `git status --short -- examples/snes` is empty. The `gc-snes-hy4-e2e` worktree was not accessed.
- Scope: this verifies source download/verification/mount handling only. It does
  not prove emulator playability, input, audio, or rendered frames (see
  `tests/e2e-strategy/STRATEGY.md`).
