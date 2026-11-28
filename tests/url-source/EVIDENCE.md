# Evidence — URL-based emulator and game source handling (item 159 / H5)

**Status:** PASS for source handling. This is **not** a playability claim: no
Kiri command was run, no session was started, and no emulator was launched.

- Date/time: `2026-11-27T22:48:32-0500`
- Worktree: `/Users/mac/orca/workspaces/game-composer/gc2-hy4-url`
- Branch: `EnzoVezzaro/gc2-hy4-url`
- Repository revision at run: `321e188727d82dca419181c143d700a8f66febc3`
- Authority/artifact: `examples/snes/gamecomposer.yml`, SHA-256
  `c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2`
- Ownership: only `tests/url-source/` was authored. `examples/snes` was read
  only. No command in this run targeted the `gc-snes-hy4-e2e` worktree or any
  of its files. No push, merge, or deploy was performed.

## Command 1 — verification harness

Exact command, from the repository root:

```sh
tests/url-source/run.sh; echo "EXIT=$?"
```

Observed response:

```text
manifest=examples/snes/gamecomposer.yml sha256=c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2
tmp=/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/gc-url-source-odgmm66x (outside repository)
--- checks ---
[PASS] manifest URL sources survive load/normalization: emulator.url=https://cdn.emulatorjs.org/4.2.3/data/loader.js sha256=69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2 maxBytes=1048576 | game.url=https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc sha256=f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad maxBytes=1048576
[PASS] normalization is idempotent on URL sources: both emulator and game source dicts unchanged by core._normalize_source
[PASS] emulator URL downloaded, digest verified, content-addressed cache: <TMP>/cache/live-emulator/69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2/loader.js size=7594 sha256=69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2 (declared 69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2, maxBytes 1048576)
[PASS] game URL downloaded, digest verified, content-addressed cache: <TMP>/cache/live-game/f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad/pocket-bugs.sfc size=262144 sha256=f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad (declared f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad, maxBytes 1048576)
[PASS] cached asset is reused without network: second call returned <TMP>/cache/live-emulator/69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2/loader.js with zero urlopen calls
[PASS] wrong declared digest is rejected: SHA-256 mismatch for https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc: expected 0000000000000000000000000000000000000000000000000000000000000000, got f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad
[PASS] maxBytes limit is enforced during download: download exceeds declared maxBytes (1)
[PASS] URL assets are mounted read-only at expected targets: emulator type=bind,src=<TMP>/cache/live-emulator/69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2/loader.js,dst=/gamecomposer/emulator/loader.js,readonly | game type=bind,src=<TMP>/cache/live-game/f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad/pocket-bugs.sfc,dst=/gamecomposer/game/pocket-bugs.sfc,readonly
[PASS] plain HTTP URL is rejected: services.snes.emulator.source.url must be an HTTPS URL without embedded credentials
[PASS] embedded credentials in URL are rejected: services.snes.game.source.url must be an HTTPS URL without embedded credentials
[PASS] URL source without sha256 is rejected: services.snes.emulator.source.sha256 is required for URL sources
[PASS] examples/snes manifest unchanged (read-only): before=c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2 after=c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2
--- result: 12/12 checks passed ---
EXIT=0
```

`<TMP>` is the run's `TemporaryDirectory`, outside the repository; it is
substituted only in the printed mount/cache paths, not in the assertions.

## Command 2 — real CLI `config` path, sources only

Exact command, from the repository root:

```sh
tests/url-source/.venv/bin/python -m gamecomposer.cli --file examples/snes/gamecomposer.yml config | tests/url-source/.venv/bin/python -c "import json,sys; d=json.load(sys.stdin); s=d['services']['snes']; print(json.dumps({'emulator':s['emulator']['source'],'game':s['game']['source']}, indent=2))"
```

Observed response:

```json
{
  "emulator": {
    "url": "https://cdn.emulatorjs.org/4.2.3/data/loader.js",
    "sha256": "69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2",
    "maxBytes": 1048576
  },
  "game": {
    "url": "https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc",
    "sha256": "f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad",
    "maxBytes": 1048576
  }
}
```

Both sources survive schema validation and normalization as URL sources, with
no `path` field.

## Command 3 — independent byte-level corroboration via curl

Exact command, from the repository root (each pipeline streams to stdout; no
files are written):

```sh
curl -fsSL --max-time 60 https://cdn.emulatorjs.org/4.2.3/data/loader.js | shasum -a 256; curl -fsSL --max-time 60 https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc | shasum -a 256; curl -fsSL --max-time 60 https://cdn.emulatorjs.org/4.2.3/data/loader.js | wc -c; curl -fsSL --max-time 60 https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc | wc -c
```

Observed response:

```text
69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2  -
f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad  -
    7594
  262144
```

The digests match the manifest declarations exactly, and both sizes are well
under the declared `maxBytes: 1048576`.

## Command 4 — manifest integrity and repository cleanliness

Exact command, from the repository root:

```sh
shasum -a 256 examples/snes/gamecomposer.yml; git status --porcelain -- examples; git status --short
```

Observed response:

```text
c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2  examples/snes/gamecomposer.yml
?? tests/url-source/
```

`git status --porcelain -- examples` produced no output (empty between the
manifest hash and the final status), confirming nothing under `examples/` was
created or modified. The only untracked path in this worktree is the new
`tests/url-source/` area.

## Findings and disposition

- The manifest's two URL sources resolve to the pinned live bytes; SHA-256,
  size bound, content-addressed caching, zero-network cache reuse, read-only
  mounts, and fail-closed validation of HTTP/credentials/missing digest are
  all observed passing.
- Negative tests mutate only in-memory copies of the source dicts from the
  loaded manifest; the manifest itself is unchanged (Command 1 final check and
  Command 4).
- Scope boundary: this verifies acquisition and mounting of URL sources only.
  Emulator behavior, game input, rendering, and playability remain unverified;
  the `gc-snes-hy4-e2e` worktree owns that evidence and was not touched here.
- Environment note: the harness needs network access to `cdn.emulatorjs.org`
  and `raw.githubusercontent.com`. The observed responses are from this run;
  a future CDN content change would fail the digest check by design.
