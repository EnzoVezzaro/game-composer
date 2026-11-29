# Historical Evidence Matrix Snapshot — Game Composer (GC follow-on T6)

> Snapshot captured at commit `08176defbe4538f7d819c1b358a9ec0cdb636aff` on 2026-11-27. It records the evidence available to that worker at that point and is not the current closeout verdict. Later evidence is indexed separately in `tests/desktop/LIVE_KIRI_EVIDENCE.md`, `examples/snes/EVIDENCE.md`, and `docs/REPORT-INTEGRATION.md`; re-run the relevant checks before making a current release claim.

**Owner:** closeout worker `hy4` / T6.
**Ownership boundary:** this file is the only file authored in this worktree. No product source, spec, config, example, or existing document was edited. No push, merge, or deploy was performed.
**Base revision:** `c78e20692a95f234002fecf210a0009481207325` (`EnzoVezzaro/gc2-hy4-evidence`, HEAD). Several cited artifacts are on other branches in the same shared object database; they are marked **branch-only** and are retrievable by `git show <sha>:<path>`. They are not checked out at HEAD.

**This matrix does not create, re-run, or upgrade evidence.** It indexes what exists, with exact commit SHA and evidence path. **No cell asserts game availability or playability.** The `Playability` column is `UNKNOWN` in all 96 cells.

## 1. Cell definition and status semantics

A cell is the intersection:

`Config (A | B) × Host (macOS | Linux | Windows | SteamOS) × Platform (SNES | PS3 | NES) × Surface (CLI | SDK | desktop | web)` = 2 × 4 × 3 × 4 = **96 cells**.

| Status | Meaning in this matrix |
| --- | --- |
| `PASS` | At least one **executed, hashable, real-host run** exists for this exact combination, at the scoped operation named in the row's `Scope / boundary` column (source acquisition, lifecycle/transport, or render/input correlation). The full commit SHA and evidence path are in the row. `PASS` never means "playable". |
| `FAIL` | A demonstrated defect for this exact combination, backed by a committed artifact. There are **zero** cell-level `FAIL`s; narrower failed sub-claims are listed in §6. |
| `UNKNOWN` | The combination is in scope but no real-host run evidence exists. This is the status of every Windows, Linux, and SteamOS host cell, because no real-host run on those hosts exists in the repository. |
| `BLOCKED` | Structurally impossible with this repository today: no manifest, no emulator core, no game/system asset, or no image. `BLOCKED` is about missing prerequisites, **not** a claim about the host. |

Two extra columns prevent the most common over-readings:

- **Host tier** is `macOS = LOCAL-KIRI` (Kiri engine compatibility was executed locally; see `docs/PLATFORM-MATRIX.md`) or `Linux / Windows / SteamOS = UNKNOWN`. Vendor documentation for Windows/Linux is *not* a real-host run, so no host tier other than macOS is promoted. SteamOS is **in scope only** (declared enum value); it is never inferred from the Linux row.
- **Playability** is `UNKNOWN` for every cell. The bar in `tests/e2e-strategy/STRATEGY.md` (`a3343198b3852ec6776830196a97ed5f90c072d6`) requires launch → real input → before/after frames → fresh-session repeat. No committed report passes that bar. `docs/E2E-EVIDENCE-INDEX.md` (`c78e20692a95f234002fecf210a0009481207325`) records every playability proposition as UNPROVEN.

**Guest vs host.** `environment.os` in the manifest is the *guest* OS, not the host. Its enum contains `linux`, `windows`, `macos`, `steamos` (`specs/game-compose.schema.json`, `321e188727d82dca419181c143d700a8f66febc3`), but `gamecomposer/runtime.py::_capability_check` rejects any guest OS other than `linux` (`321e188727d82dca419181c143d700a8f66febc3`). All real runs below used a **Linux guest on a macOS host**. Declaring `macos`, `windows`, or `steamos` as a guest OS fails preflight; the host-axis rows below describe the machine running Game Composer.

## 2. Axis definitions

| Axis | Value | Definition and exact source |
| --- | --- | --- |
| Config A | URL + SHA | `emulator.source.url` + `sha256` and `game.source.url` + `sha256` (+ `maxBytes`). Committed examples: `examples/snes/gamecomposer.yml` and `examples/nes/gamecomposer.yml`, both `321e188727d82dca419181c143d700a8f66febc3` (E09/E10). Schema branch: `specs/game-compose.schema.json`, same commit (E08). |
| Config B | local sources | `source.path` from the manifest directory. Schema permits `path` (E08); `docs/user-guide.md` (`90584c380fe949141dda1cc552d3a977ac46b99d`, E25) and `docs/GAMECOMPOSER-SPEC.md` (`5b363c14a2ffc950707d72e395598f5ad501b394`, E26) show illustrative local examples. The only executed local-source manifest is `tests/cli/gamecomposer.local.yml` at `f833ee7524e02e2e6651f73114e9528b68321e95` (E15), NES only. No local-source SNES manifest or local SNES emulator/game asset is committed. |
| Host macOS | Darwin arm64 | Real Kiri runs: `kiri version` / `kiri boot` / `kiri ps` in `docs/PLATFORM-MATRIX.md` (E02), and `uname -a` = Darwin 25.6.0 arm64 in `tests/cli/evidence/environment.20261128T035131Z.txt` (E15). Engine compatibility only. |
| Host Linux | no real-host run | `docs/PLATFORM-MATRIX.md` (E02) marks it `SUPPORTED (vendor)`; `docs/REVIEW-NOTES.md` (E03) records vendor URLs unreachable and R4 "vendor-inferred, not locally proven". The Linux *guest* in every container is not a Linux *host* run. |
| Host Windows | no real-host run | `docs/PLATFORM-MATRIX.md` (E02) marks it `SUPPORTED (beta, vendor)` via WSL2; no command was run on a Windows host here. |
| Host SteamOS | in scope only | Enum value in E08/E26; PLATFORM-MATRIX (E02) keeps it `UNKNOWN` (read-only root, `.deb`/`.rpm` installer, no vendor statement). No Steam Deck run exists. |
| Platform SNES | NES | Committed manifests at E09/E10. |
| Platform PS3 | — | No manifest, core, firmware, game, or image in any tracked file; `docs/PS3-ADAPTER-FEASIBILITY.md` (`73cfd83325fd3e17c193fc708acf789ebf713798`, E16) documents the blocker. EmulatorJS lists PSX, not PS3/RPCS3. |
| Surface CLI | `gamecomposer/cli.py` (`321e188727d82dca419181c143d700a8f66febc3`, E06). Only E15 drove it against real Kiri. |
| Surface SDK | `sdk/src/*` (`ac2e78db073d4131667f1870486f2f8f6a811bde`) and `gamecomposer/sdk.py` (E06). Tests E17/E18 use mocked transports; no SDK-driven real run exists. |
| Surface desktop | `desktop/src/*` (`d87c8c9aeb6fdcd72377d6847e6da2c80697c418`); `desktop/docs/review-note.md` (E19) labels the shell UNVERIFIED. Adapter wiring test only, no live UI/game run. |
| Surface web | `examples/nes/image/player.html` + `serve.py` and `examples/snes/image/player.html` + `serve.py` (E06/E27). Narrow NES render/input-correlation evidence at E13 is self-labelled INCONCLUSIVE. |

## 3. Evidence ledger (exact commit SHA + path)

Every row in §4 cites these IDs. Each ID resolves to the full 40-hex commit SHA, the evidence path, and a SHA-256 of the committed blob. "Presence" states whether the commit is in HEAD's history or branch-only.

| ID | Full commit SHA | Evidence path | SHA-256 of blob at that commit | Presence | What it establishes / boundary |
| --- | --- | --- | --- | --- | --- |
| E01 | `c78e20692a95f234002fecf210a0009481207325` | `docs/E2E-EVIDENCE-INDEX.md` | `29ecc515a2e740e43ea89c6abf727816f07b58553b3b85dcf1e25d0be9c35e60` | HEAD | Per-finding PROVEN/UNPROVEN index. Every playability proposition UNPROVEN; no completed report, raw E2E launch/input log, emulator identity, or before/after frame pair. |
| E02 | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | `9923a86f358c9d20fabffa0f26eee26373b944ce1d083e4854040d9d246408c2` | HEAD | macOS Kiri compatibility executed locally; Windows/Linux vendor-tier only; SteamOS UNKNOWN; explicit playability boundary. |
| E03 | `914d1a0e8f00fbbf921e7bfb5fbe36e1acaf5d27` | `docs/REVIEW-NOTES.md` | `3e97677c093a4740826639023e8b468bcf96b527ab2f35c9f6c4dc6690d34132` | HEAD | R1 (no E2E pass record), R4 (Windows/Linux vendor-inferred), R5 (CLI documented before implementation at review time). |
| E04 | `a3343198b3852ec6776830196a97ed5f90c072d6` | `tests/e2e-strategy/STRATEGY.md` | `8eedbd66e8cf4e601f1f2b3a0bd35e077f1d75f79c647a6eafd80d7152388d30` | HEAD | PASS bar: launch, identified emulator, real input, before/after frames, two sessions, reproducibility. Static/HTTP/mock evidence is explicitly insufficient. |
| E05 | `a3343198b3852ec6776830196a97ed5f90c072d6` | `tests/e2e-strategy/REPORT_TEMPLATE.md` | `f5243321aa42ad11b22ee56b3bcb327b614cc270d3e5d81511b837e1452dc47d` | HEAD | Blank template; no filled report in HEAD history. |
| E06 | `321e188727d82dca419181c143d700a8f66febc3` | `gamecomposer/cli.py`, `gamecomposer/sdk.py`, `gamecomposer/runtime.py`, `examples/nes/image/player.html`, `examples/snes/image/player.html` | `94c47802a48659d3cd4b6e061ab4f1139e389e03255c9a1fdf88d55d4b638c6a` (runtime.py) | HEAD | Source-only implementation; integration commit. No run record accompanies it. |
| E07 | `321e188727d82dca419181c143d700a8f66febc3` | `gamecomposer/runtime.py` | `94c47802a48659d3cd4b6e061ab4f1139e389e03255c9a1fdf88d55d4b638c6a` | HEAD | Lines 212–215 reject non-`linux` guest OS; `_run_service` returns `started` without health check (E01 F20). |
| E08 | `321e188727d82dca419181c143d700a8f66febc3` | `specs/game-compose.schema.json` | `20a859b9057b0718e127c7ff9b84258b8aaf7dc5ed996064be8abb740a271d86` | HEAD | `source` is `oneOf` `path` or `url`+`sha256`; `environment.os` enum includes all four host names; Kiri executes Linux containers only. |
| E09 | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | `c1d7c9244417b35ca9085ee0c073dda50de3134bb04a4f058bd652aceebfb0f2` | HEAD | Config A / SNES: EmulatorJS loader and `pocket-bugs.sfc` declared by URL+SHA. No local SNES emulator/game asset is committed beside it. |
| E10 | `321e188727d82dca419181c143d700a8f66febc3` | `examples/nes/gamecomposer.yml` | `3bd9ddc5bc364b7f8f585dc328a45f58ecbb047a3a9de73aca9bf86a95e67b32` | HEAD | Config A / NES: JSNES and table-tennis ROM declared by URL+SHA; declared game SHA `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3`. |
| E11 | `321e188727d82dca419181c143d700a8f66febc3` | `examples/nes/green.nes` | `ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33` | HEAD | Committed 24,592-byte fixture. Does **not** match E10's declared SHA or the 40,976-byte asset in E22 (E01 F19). |
| E12 | `931906ad705de35801c004e9d7ec0f31d98f0e8d` | `tests/url-source/EVIDENCE.md` | `55e8023211f012e1f3eda2f35d3588cafcec73b388c42313ad57981be78fe00a` | branch-only (`EnzoVezzaro/gc2-hy4-url`) | Real run at revision `321e188…`: 12/12 URL-source checks pass (live HTTPS fetch, SHA match, maxBytes, cache reuse, read-only mounts, fail-closed negatives) plus real CLI `config`. Self-limited: no Kiri launch, no emulator, no playability. |
| E13 | `9597f0e4d13767ae6ae17311a151912a17947cdf` | `docs/PLAYER-EVIDENCE.md` | `3cec347a1c86210aa949f28537e180685196dce823d1ca63ff78e2ca92ec0e70` | branch-only (`EnzoVezzaro/gc2-hy4-player`) | macOS 26.6.2 headless Chrome: NES page loads, renders emulator canvas, one `x`→NES-A input-correlated freeze in two fresh sessions. Self-verdict **INCONCLUSIVE for playability**; no device-level register read, no gamepad, no save/audio. |
| E14 | `f2daa2632d0a1cde35476f633136bd0b41360572` | `tests/e2e/run.mjs`, `tests/e2e-strategy/STRATEGY.md` | `37e066f9c9116bfaf66d57f23e6a26b5ca59ceef1fae757d4afafbbc8cfed5e9` (run.mjs) | branch-only (`EnzoVezzaro/gc2-codex-e2e`) | Executable NES input-correlation harness added. Outputs are git-ignored; **no committed run report or artifact JSON**. A harness is not a pass. |
| E15 | `f833ee7524e02e2e6651f73114e9528b68321e95` | `tests/cli/README.md`, `tests/cli/gamecomposer.local.yml`, `tests/cli/evidence/SUMMARY.20261128T035131Z.md`, `tests/cli/evidence/environment.20261128T035131Z.txt`, `tests/cli/evidence/up.20261128T035131Z.txt`, `tests/cli/evidence/kiri-inspect.20261128T035131Z.txt`, `tests/cli/evidence/kiri-logs.20261128T035131Z.txt`, `tests/cli/evidence/http-rom.20261128T035131Z.txt` | `dd6acef01a396424f6a49891c48ca9571c56cbce935be7588fca0a1323cdd4fc` (SUMMARY), `d9d394889d443d5d6964dcc49822db86288abb2c4e5b049deb1a58444fa0dd00` (up), `4ae0ab66c44295d49437cf23fe27d5ca5d467bcf14af72f7cc693b446629609e` (inspect), `3d454dd8da5ff173518a6e859aa0228ee0df9009dc698c273b144f3a737355dc` (http-rom) | branch-only (`EnzoVezzaro/gc2-hy4-cli`) | Two real Kiri runs on Darwin arm64: CLI `config`/`up`/`status`/`down`, container `gc-19bdbea938a0-nes` running with read-only local bind mounts, HTTP 200 for page/emulator/ROM/license with byte-exact local hashes. Self-limited: no input, no frames, no saves, no playability. |
| E16 | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | `29366a73bcab80081961a22e63589cf05513e18d36e74e37f5177e780c558a4c` | branch-only (`EnzoVezzaro/gc2-codex-review`) | PS3/RPCS3 blocker: no core, firmware, game, manifest, or image; EmulatorJS supplies PSX only; guest OS must be Linux. Acceptance requires an external RPCS3 host adapter with launch+input+display evidence. |
| E17 | `c52804deb6b552d529a6b5c2479426541b8fc7b6` | `sdk/test/sdk.test.mjs` | `5dbcf2b9ec36233e5bf2f314f3f34d82f111a1f34903b2c5fbc13e5ef3926c3f` | branch-only (`EnzoVezzaro/gc2-codex-sdk`) | Mocked transport; config parsing and `up`/`down`/`status` forwarding only. E01 F16: contract-level, explicitly not playability evidence. |
| E18 | `770a9a460877bcb80290b30f700a04cb62961a73` | `tests/python-sdk/test_lifecycle_contract.py` | `cf4fb58f0eeed2ca2813715b5b50b112bbae0462683446149f3aea7571f5e669` | branch-only (`EnzoVezzaro/gc2-codex-python`) | `unittest.mock.patch` replaces runtime invoke/execute; no runtime launched. |
| E19 | `d6d47f992b5bb0d64eaa1b9eff384b27e85d94b6` | `desktop/docs/review-note.md`, `desktop/test/contract-adapter.test.cjs` | `2129d46ae62df88eecceb5bbe2b3803e46f77aeedaeb3dfdbf473b0422b92f52` (review-note), `718751135403012d499988af7810597300fddfe2c84c740ebaf521a57a4c22bc` (test) | branch-only (`EnzoVezzaro/gc2-codex-desktop-2`) | Adapter wiring test; shell described as unverified; no live desktop UI or rendered game. |
| E20 | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` | `tests/schema/validation-run.log` | `4e2b12f28b454619c2c8cab512f90a47aba2b64aeceb086f140b5453485ae954` | branch-only (`EnzoVezzaro/gc2-hy4-schema`) | Real schema run logs exist (3/3 pass) but are not E2E; proves this index can identify real logs when they exist. |
| E21 | `7a133186e14538173e420bfa981232f61b359a0f` | `docs/E2E-INDEPENDENT-REVIEW.md` | `cb5bd152a88fb2e304bf86413676d8d5cec92ae7bab95c6337b7d6fd8d3ccc73` | branch-only (`EnzoVezzaro/gc2-codex-e2ereview`) | Independent review disposition: UNVERIFIED for playable E2E. |
| E22 | `4c9684fccbad7ca2094bfe81161e2d9f9ecaef9f` | `docs/OVERALL-REVIEW.md` | `ce7e6f834ee93107f68f7a429358d0c8404eb7166c4882eb985ac6bd2e6650ff` | branch-only (`EnzoVezzaro/gc2-codex-review`) | Narrates a local CLI/Kiri + HTTP-200 smoke pass; self-labels it delivery smoke, not browser rendering. No raw HTTP log or frame attached. |
| E23 | `fd24a24b6443e45747a7e0d25e509cac1ec47e1b` | `docs/E2E-CONSOLIDATED.md` | `bdb0ab5d5b49f09eafc558ced6779f26656cec358df616b237115266afb0535c` | branch-only (`EnzoVezzaro/gc2-hy4-review`) | H3 C01–C18 PASS/FAIL/INCONCLUSIVE table; documentary review, not a run. |
| E24 | `fceca49ce11de05745e5cd4e33090516b13257dd` | `docs/PLAYER-UX.md` | `43406edcfe1f531284c5e78ff7555fd3a42de36030e60f12d5f67b58fb1de643` | HEAD | Contract-only; §10 gates every playability statement on real browser/core E2E. |
| E25 | `90584c380fe949141dda1cc552d3a977ac46b99d` | `docs/user-guide.md` | `6ce781b5bbcd2ef2166ddf3da4eafa70c32a0d9efb4044cc5763161d38a3b376` | HEAD | Documents `path` and `url` sources; states no E2E launch/input/display was performed. |
| E26 | `5b363c14a2ffc950707d72e395598f5ad501b394` | `docs/GAMECOMPOSER-SPEC.md` | `43daeaaf35e3286c873e6dff5bdb77ef818522a2bda080d44dd9d64e9bd592a4` | HEAD | §4.3 local/URL source contract; §8 records launch/input/display as UNKNOWN. |
| E27 | `321e188727d82dca419181c143d700a8f66febc3` | `examples/nes/image/player.html`, `examples/snes/image/player.html` | `757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97` (NES page) | HEAD | Player source; JSNES is constructed only after a user click; no committed rendered frame or input response. |

## 4. The matrix — 96 cells

Read `Status` as the scoped, executed claim only. `Playability` is deliberately `UNKNOWN` everywhere. Every row carries the exact commit SHA and evidence path for its status; where `UNKNOWN` or `BLOCKED`, the cited artifact is the one that establishes the absence/blocker, not a ran test.

### 4.1 Config A — URL + SHA

| Config | Host | Host tier | Platform | Surface | Status | Playability | Commit SHA | Evidence path | Scope / boundary |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | macOS | LOCAL-KIRI | SNES | CLI | **PASS** | UNKNOWN | `931906ad705de35801c004e9d7ec0f31d98f0e8d` | `tests/url-source/EVIDENCE.md` | 12/12 source-handling checks + real CLI `config` on URL manifest; digest/cache/mount verified. No Kiri `up`, no emulator, no game. |
| A | macOS | LOCAL-KIRI | SNES | SDK | UNKNOWN | UNKNOWN | `c52804deb6b552d529a6b5c2479426541b8fc7b6` | `sdk/test/sdk.test.mjs` | Mocked transport only; no SDK-driven URL-source run on this host. |
| A | macOS | LOCAL-KIRI | SNES | desktop | UNKNOWN | UNKNOWN | `d6d47f992b5bb0d64eaa1b9eff384b27e85d94b6` | `desktop/docs/review-note.md` | Shell UNVERIFIED; no desktop-driven URL-source run. |
| A | macOS | LOCAL-KIRI | SNES | web | UNKNOWN | UNKNOWN | `c78e20692a95f234002fecf210a0009481207325` | `docs/E2E-EVIDENCE-INDEX.md` | F08: no committed browser render/input artifact; untracked captures U01–U03 are byte-identical, U04 unpaired. |
| A | macOS | LOCAL-KIRI | PS3 | CLI | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | No PS3 manifest/core/game/image; no URL+SHA fixture to fetch. |
| A | macOS | LOCAL-KIRI | PS3 | SDK | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker; no PS3 adapter for SDK to drive. |
| A | macOS | LOCAL-KIRI | PS3 | desktop | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker; external RPCS3 host adapter not implemented. |
| A | macOS | LOCAL-KIRI | PS3 | web | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | EmulatorJS provides PSX, not PS3/RPCS3; calling PSX "PS3" would fabricate support. |
| A | macOS | LOCAL-KIRI | NES | CLI | UNKNOWN | UNKNOWN | `c78e20692a95f234002fecf210a0009481207325` | `docs/E2E-EVIDENCE-INDEX.md` | URL manifest E10 declared but no URL-fetch/Kiri run recorded for it; committed ROM E11 fails the declared-SHA check (F19). |
| A | macOS | LOCAL-KIRI | NES | SDK | UNKNOWN | UNKNOWN | `c52804deb6b552d529a6b5c2479426541b8fc7b6` | `sdk/test/sdk.test.mjs` | Contract/mock only; no URL-NES SDK run. |
| A | macOS | LOCAL-KIRI | NES | desktop | UNKNOWN | UNKNOWN | `d6d47f992b5bb0d64eaa1b9eff384b27e85d94b6` | `desktop/docs/review-note.md` | No desktop URL-NES run; shell unverified. |
| A | macOS | LOCAL-KIRI | NES | web | UNKNOWN | UNKNOWN | `c78e20692a95f234002fecf210a0009481207325` | `docs/E2E-EVIDENCE-INDEX.md` | E13's narrow browser evidence used local emulator source, not a config-A URL fetch; playability INCONCLUSIVE. |
| A | Linux | UNKNOWN | SNES | CLI | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | No real Linux-host run; vendor docs unreachable here (E03 R4). E12 ran on macOS only. |
| A | Linux | UNKNOWN | SNES | SDK | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; SDK tests mocked and host-agnostic. |
| A | Linux | UNKNOWN | SNES | desktop | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Linux desktop run. |
| A | Linux | UNKNOWN | SNES | web | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Linux browser/core E2E. |
| A | Linux | UNKNOWN | PS3 | CLI | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Repo-wide PS3 blocker; host remains UNKNOWN independently of this block. |
| A | Linux | UNKNOWN | PS3 | SDK | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| A | Linux | UNKNOWN | PS3 | desktop | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| A | Linux | UNKNOWN | PS3 | web | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker; PSX core is not PS3. |
| A | Linux | UNKNOWN | NES | CLI | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | No real Linux-host run; URL-NES fetch unverified on any host. |
| A | Linux | UNKNOWN | NES | SDK | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; mocked SDK only. |
| A | Linux | UNKNOWN | NES | desktop | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Linux desktop run. |
| A | Linux | UNKNOWN | NES | web | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Linux browser E2E. |
| A | Windows | UNKNOWN | SNES | CLI | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Vendor/beta tier only; no real Windows-host run. |
| A | Windows | UNKNOWN | SNES | SDK | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; mocked SDK only. |
| A | Windows | UNKNOWN | SNES | desktop | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Windows desktop run. |
| A | Windows | UNKNOWN | SNES | web | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Windows browser E2E. |
| A | Windows | UNKNOWN | PS3 | CLI | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Repo-wide PS3 blocker; host stays UNKNOWN. |
| A | Windows | UNKNOWN | PS3 | SDK | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| A | Windows | UNKNOWN | PS3 | desktop | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| A | Windows | UNKNOWN | PS3 | web | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| A | Windows | UNKNOWN | NES | CLI | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | No real Windows-host run. |
| A | Windows | UNKNOWN | NES | SDK | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; mocked SDK only. |
| A | Windows | UNKNOWN | NES | desktop | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Windows desktop run. |
| A | Windows | UNKNOWN | NES | web | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Windows browser E2E. |
| A | SteamOS | UNKNOWN | SNES | CLI | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | In scope (enum) only; no Deck run; not inferred from Linux. |
| A | SteamOS | UNKNOWN | SNES | SDK | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | In scope only; no SDK run on SteamOS. |
| A | SteamOS | UNKNOWN | SNES | desktop | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | In scope only; no desktop run on SteamOS. |
| A | SteamOS | UNKNOWN | SNES | web | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | In scope only; no browser run on SteamOS. |
| A | SteamOS | UNKNOWN | PS3 | CLI | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Repo-wide PS3 blocker; host in scope only. |
| A | SteamOS | UNKNOWN | PS3 | SDK | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| A | SteamOS | UNKNOWN | PS3 | desktop | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| A | SteamOS | UNKNOWN | PS3 | web | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| A | SteamOS | UNKNOWN | NES | CLI | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | In scope only; no Deck run. |
| A | SteamOS | UNKNOWN | NES | SDK | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | In scope only; no SDK run. |
| A | SteamOS | UNKNOWN | NES | desktop | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | In scope only; no desktop run. |
| A | SteamOS | UNKNOWN | NES | web | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | In scope only; no browser run. |

### 4.2 Config B — local sources

| Config | Host | Host tier | Platform | Surface | Status | Playability | Commit SHA | Evidence path | Scope / boundary |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B | macOS | LOCAL-KIRI | SNES | CLI | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | Manifest is URL-only; no local SNES emulator or game asset committed next to it. |
| B | macOS | LOCAL-KIRI | SNES | SDK | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES manifest/assets for SDK to drive. |
| B | macOS | LOCAL-KIRI | SNES | desktop | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES manifest/assets; shell also unverified. |
| B | macOS | LOCAL-KIRI | SNES | web | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | `examples/snes/image/` has player/serve/Dockerfile but no local core or ROM; no local-source run. |
| B | macOS | LOCAL-KIRI | PS3 | CLI | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | No PS3 adapter, core, or operator-supplied asset in repo. |
| B | macOS | LOCAL-KIRI | PS3 | SDK | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | macOS | LOCAL-KIRI | PS3 | desktop | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | macOS | LOCAL-KIRI | PS3 | web | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker; PSX core is not PS3. |
| B | macOS | LOCAL-KIRI | NES | CLI | **PASS** | UNKNOWN | `f833ee7524e02e2e6651f73114e9528b68321e95` | `tests/cli/evidence/SUMMARY.20261128T035131Z.md` | Two real Kiri runs: CLI `config`/`up`/`status`/`down`, container running with read-only local bind mounts, HTTP 200 byte-exact for page/core/ROM/license. No input, frames, saves, or playability. |
| B | macOS | LOCAL-KIRI | NES | SDK | UNKNOWN | UNKNOWN | `770a9a460877bcb80290b30f700a04cb62961a73` | `tests/python-sdk/test_lifecycle_contract.py` | Lifecycle calls mocked; no SDK-driven real Kiri run. |
| B | macOS | LOCAL-KIRI | NES | desktop | UNKNOWN | UNKNOWN | `d6d47f992b5bb0d64eaa1b9eff384b27e85d94b6` | `desktop/docs/review-note.md` | Adapter wiring test only; no live desktop UI or rendered game. |
| B | macOS | LOCAL-KIRI | NES | web | UNKNOWN | UNKNOWN | `9597f0e4d13767ae6ae17311a151912a17947cdf` | `docs/PLAYER-EVIDENCE.md` | Load/render plus one input-correlated freeze in two sessions, but self-verdict INCONCLUSIVE; not a PASS under E04. |
| B | Linux | UNKNOWN | SNES | CLI | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host also has no real run. |
| B | Linux | UNKNOWN | SNES | SDK | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host UNKNOWN. |
| B | Linux | UNKNOWN | SNES | desktop | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host UNKNOWN. |
| B | Linux | UNKNOWN | SNES | web | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host UNKNOWN. |
| B | Linux | UNKNOWN | PS3 | CLI | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Repo-wide PS3 blocker; host stays UNKNOWN. |
| B | Linux | UNKNOWN | PS3 | SDK | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | Linux | UNKNOWN | PS3 | desktop | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | Linux | UNKNOWN | PS3 | web | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | Linux | UNKNOWN | NES | CLI | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Local-NES CLI PASS E15 was macOS only; no real Linux-host run. |
| B | Linux | UNKNOWN | NES | SDK | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; SDK mocked. |
| B | Linux | UNKNOWN | NES | desktop | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Linux desktop run. |
| B | Linux | UNKNOWN | NES | web | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Linux browser E2E. |
| B | Windows | UNKNOWN | SNES | CLI | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host vendor/beta only. |
| B | Windows | UNKNOWN | SNES | SDK | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host UNKNOWN. |
| B | Windows | UNKNOWN | SNES | desktop | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host UNKNOWN. |
| B | Windows | UNKNOWN | SNES | web | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host UNKNOWN. |
| B | Windows | UNKNOWN | PS3 | CLI | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Repo-wide PS3 blocker; host stays UNKNOWN. |
| B | Windows | UNKNOWN | PS3 | SDK | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | Windows | UNKNOWN | PS3 | desktop | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | Windows | UNKNOWN | PS3 | web | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | Windows | UNKNOWN | NES | CLI | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Local-NES CLI PASS E15 was macOS only; no real Windows-host run. |
| B | Windows | UNKNOWN | NES | SDK | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; SDK mocked. |
| B | Windows | UNKNOWN | NES | desktop | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Windows desktop run. |
| B | Windows | UNKNOWN | NES | web | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host UNKNOWN; no Windows browser E2E. |
| B | SteamOS | UNKNOWN | SNES | CLI | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host in scope only. |
| B | SteamOS | UNKNOWN | SNES | SDK | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host in scope only. |
| B | SteamOS | UNKNOWN | SNES | desktop | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host in scope only. |
| B | SteamOS | UNKNOWN | SNES | web | BLOCKED | UNKNOWN | `321e188727d82dca419181c143d700a8f66febc3` | `examples/snes/gamecomposer.yml` | No local-source SNES assets; host in scope only. |
| B | SteamOS | UNKNOWN | PS3 | CLI | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Repo-wide PS3 blocker; host in scope only. |
| B | SteamOS | UNKNOWN | PS3 | SDK | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | SteamOS | UNKNOWN | PS3 | desktop | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | SteamOS | UNKNOWN | PS3 | web | BLOCKED | UNKNOWN | `73cfd83325fd3e17c193fc708acf789ebf713798` | `docs/PS3-ADAPTER-FEASIBILITY.md` | Same blocker. |
| B | SteamOS | UNKNOWN | NES | CLI | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Local-NES CLI PASS E15 was macOS only; no SteamOS run. |
| B | SteamOS | UNKNOWN | NES | SDK | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host in scope only; no SDK run. |
| B | SteamOS | UNKNOWN | NES | desktop | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host in scope only; no desktop run. |
| B | SteamOS | UNKNOWN | NES | web | UNKNOWN | UNKNOWN | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` | Host in scope only; no browser run. |

## 5. Tally

| Status | Config A | Config B | Total |
| --- | --- | --- | --- |
| PASS (scoped, never playability) | 1 | 1 | **2** |
| FAIL (cell-level) | 0 | 0 | **0** |
| UNKNOWN | 31 | 15 | **46** |
| BLOCKED | 16 | 32 | **48** |
| Total | 48 | 48 | **96** |

`Playability = UNKNOWN`: **96 / 96**. `Host tier = UNKNOWN`: **72 / 96** (all Linux, Windows, and SteamOS cells). No Windows or Linux row is promoted to PASS, and no host conclusion is borrowed from vendor documentation or from the Linux guest inside a macOS-hosted container.

## 6. Narrow failed sub-claims (not cell statuses)

These are demonstrated negatives about artifacts, not about a config × host × platform × surface combination. They are recorded so the matrix cannot be read as "nothing has ever failed".

| Sub-claim | Verdict | Commit SHA | Evidence path |
| --- | --- | --- | --- |
| Committed NES fixture matches E10's declared game SHA-256 (`051224…`) | **FAIL** (mismatch: committed `ee1977…`, 24,592 B vs declared asset 40,976 B) | `321e188727d82dca419181c143d700a8f66febc3` | `examples/nes/green.nes`, `examples/nes/gamecomposer.yml`; indexed as F19 in `docs/E2E-EVIDENCE-INDEX.md` (`c78e20692a95f234002fecf210a0009481207325`) |
| `_run_service` requires a running/healthy container before returning `started` | **FAIL** (source-inspected defect; returns `started` regardless) | `321e188727d82dca419181c143d700a8f66febc3` | `gamecomposer/runtime.py` lines 260–276; indexed as F20 in `docs/E2E-EVIDENCE-INDEX.md` |
| Untracked SNES "before"/"after" captures show a response to input | **FAIL** for that proposition (`U01`–`U03` share one SHA-256; `U04` unpaired) | `c78e20692a95f234002fecf210a0009481207325` | `docs/E2E-EVIDENCE-INDEX.md` §3 and F06 |
| A completed E2E report exists for any emulator/game pair | **FAIL** for existence (blank template only; harness artifacts git-ignored) | `a3343198b3852ec6776830196a97ed5f90c072d6` (template), `f2daa2632d0a1cde35476f633136bd0b41360572` (harness) | `tests/e2e-strategy/REPORT_TEMPLATE.md`, `tests/e2e/run.mjs`; indexed as F01 in E01 |

## 7. Reproduction

Run from this repository root at `c78e20692a95f234002fecf210a0009481207325`:

```sh
# HEAD presence and identity
git rev-parse HEAD
git log -1 --format='%H %s'

# Verify any ledger row: full SHA, path, and blob hash
git cat-file -p 931906ad705de35801c004e9d7ec0f31d98f0e8d:tests/url-source/EVIDENCE.md | shasum -a 256
git cat-file -p f833ee7524e02e2e6651f73114e9528b68321e95:tests/cli/evidence/SUMMARY.20261128T035131Z.md | shasum -a 256
git cat-file -p 73cfd83325fd3e17c193fc708acf789ebf713798:docs/PS3-ADAPTER-FEASIBILITY.md | shasum -a 256
git cat-file -p 9597f0e4d13767ae6ae17311a151912a17947cdf:docs/PLAYER-EVIDENCE.md | shasum -a 256

# Confirm branch-only commits are real commits in the shared object DB
git branch -a --contains f833ee7524e02e2e6651f73114e9528b68321e95
git branch -a --contains 73cfd83325fd3e17c193fc708acf789ebf713798

# No real-host Linux/Windows/SteamOS run, no PS3 asset, no filled report
git log --all --oneline --grep='linux host\|windows host\|steamos host' -i
git rev-list --objects --all | grep -iE 'ps3|rpcs3|\.iso$|\.pup$' || true
git rev-list --objects --all | grep -iE 'report\.json|report.*\.md' | grep -i e2e || true
```

## 8. Bottom line

Two scoped `PASS` cells exist: config A / macOS / SNES / CLI (URL source acquisition and verification, `931906ad705de35801c004e9d7ec0f31d98f0e8d`) and config B / macOS / NES / CLI (real Kiri lifecycle and byte-exact local HTTP delivery, `f833ee7524e02e2e6651f73114e9528b68321e95`). Everything else is `UNKNOWN` (no real-host run) or `BLOCKED` (no PS3 capability anywhere; no local-source SNES assets). No cell is a playability claim, no game availability is inferred from a declared URL/SHA or from a container start, and Windows/Linux/SteamOS remain `UNKNOWN` hosts. No push, merge, or deploy was performed.
