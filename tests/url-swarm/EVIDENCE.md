# Evidence — Config A (URL + SHA-256) offline swarm verification

**Status:** PASS, 14/14 checks. This is an offline source-handling check, **not**
a playability claim and **not** a live-fetch claim. No network request was made,
no Kiri command was run, and no file outside `tests/url-swarm/` was written.

- Date/time: `2026-11-28` (workspace session)
- Worktree: `/Users/mac/orca/workspaces/game-composer/gc2-hy4-url`
- Branch: `EnzoVezzaro/gc2-hy4-url`
- Pinned artifact revision: `931906ad705de35801c004e9d7ec0f31d98f0e8d`
- Ownership: only `tests/url-swarm/` was authored. `examples/`, `specs/`,
  `gamecomposer/`, `tests/url-source/`, and all other worktrees were read only.

## Command 1 — offline verification harness

Exact command, from the repository root:

```sh
tests/url-swarm/run.sh; echo "EXIT=$?"
```

Observed response:

```text
Config A (URL + SHA-256) offline verification from committed artifacts
base=931906ad705de35801c004e9d7ec0f31d98f0e8d (pinned git revision)
tmp=/Users/mac/orca/workspaces/game-composer/gc2-hy4-url/tests/url-swarm/.verify-piak4i1h (inside tests/url-swarm, removed on exit)
python=3.14.7
guards: real subprocess blocked (no Kiri); real urlopen blocked (no network)
--- checks ---
[PASS] committed artifacts match pinned digests (working tree read-only): examples/snes/gamecomposer.yml=c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2 | examples/nes/gamecomposer.yml=3bd9ddc5bc364b7f8f585dc328a45f58ecbb047a3a9de73aca9bf86a95e67b32 | specs/game-compose.schema.json=20a859b9057b0718e127c7ff9b84258b8aaf7dc5ed996064be8abb740a271d86 | tests/url-source/EVIDENCE.md=55e8023211f012e1f3eda2f35d3588cafcec73b388c42313ad57981be78fe00a | examples/nes/green.nes=ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33
[PASS] both committed manifests declare URL+sha256+maxBytes and no path: snes.emulator.sha256=69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2 | snes.game.sha256=f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad | nes.emulator.sha256=84946f0dae4bcf3b2dfebe84ad3bfeb1dbcb413bd9b1a69e1f45910a95fd7b41 | nes.game.sha256=05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3
[PASS] committed schema enforces URL+sha256 (oneOf path): oneOf(path | url+sha256); url ^https://; sha256 64-hex; both manifests validate
[PASS] Config A sources survive core._normalize_source idempotently: 4/4 declared sources accepted and unchanged by core._normalize_source
[PASS] plain HTTP rejected by real normalizer: services.snes.emulator.source.url must be an HTTPS URL without embedded credentials
[PASS] embedded credentials rejected by real normalizer: services.nes.game.source.url must be an HTTPS URL without embedded credentials
[PASS] missing sha256 rejected by real normalizer: services.snes.game.sha256 is required for URL sources
[PASS] real _source_path verifies SHA-256 into content-addressed cache: cache-good/ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33/green.nes size=24592 sha256=ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33 urlopen_calls=1
[PASS] cached asset reused without network: reused cache-good/ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33/green.nes with zero urlopen calls
[PASS] wrong declared digest rejected by real _source_path: SHA-256 mismatch for https://assets.invalid/offline/green.nes: expected 0000000000000000000000000000000000000000000000000000000000000000, got ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33
[PASS] maxBytes enforced by real _source_path: download exceeds declared maxBytes (1)
[PASS] URL asset mounted read-only by real _source_mount: type=bind,src=<TMP>/cache-good/ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33/green.nes,dst=/gamecomposer/emulator/green.nes,readonly
[PASS] Config A declarations match committed H5 live-run evidence: 3/3 declared SNES digests appear in committed H5 EVIDENCE.md (no refetch)
[PASS] no Kiri subprocess and no network call occurred: subprocess guard=active (only git show); urlopen guard=active (3 replayed fakes, 0 real)
--- result: 14/14 checks passed ---
EXIT=0
```

`<TMP>` is the harness's temporary directory inside `tests/url-swarm/`; it is
removed on exit and never committed. The three fake `urlopen` calls replay the
committed `examples/nes/green.nes` blob; no real HTTP request occurred.

## Command 2 — repository cleanliness before commit

Exact command, from the repository root:

```sh
git status --short && echo "---leftovers---" && find tests/url-swarm -maxdepth 2 -type d -print && echo "---outside writes check---" && git status --porcelain -- examples specs gamecomposer tests/url-source
```

Observed response:

```text
?? tests/url-swarm/
---leftovers---
tests/url-swarm
---outside writes check---
```

The temp directory was removed; the only untracked path is the new
`tests/url-swarm/` area, and no file under `examples/`, `specs/`,
`gamecomposer/`, or `tests/url-source/` was created or modified.

## Findings and disposition

- Config A's declared URL/SHA-256 contract is consistent across both committed
  manifests, the committed schema, and the committed H5 live-run evidence.
- The real implementation's SHA-256 check, content-addressed cache, zero-network
  cache reuse, `maxBytes` enforcement, read-only mount, and fail-closed
  validation all pass with network and subprocess access blocked.
- Scope boundary: the committed declarations and code path are verified, not
  today's CDN bytes, not a container start, not emulator input/display, and not
  playability. No push, merge, restart, or deploy was performed.
- The exact commit SHA for this evidence is reported to the coordinating
  session in the worker completion message.
