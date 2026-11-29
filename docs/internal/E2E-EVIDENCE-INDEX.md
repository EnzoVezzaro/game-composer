# E2E Evidence Index — Game Composer (GC closeout item 159 / hy4 H9)

**Owner:** closeout worker `hy4` / H9.
**Ownership boundary:** `docs/E2E-EVIDENCE-INDEX.md` is the only file authored in this worktree. No product source, spec, or example was edited; no push, merge, or deploy was performed.

**This document indexes evidence; it does not create, re-run, or upgrade it.**
No playability claim is made here. Every playability proposition in §4 is **UNPROVEN**: the repository contains no completed emulator E2E report, no raw launch/input log, no emulator identity record, and no before/after display frame pair with timestamps and SHA-256.

## 1. Method and status semantics

- **SHA-256 of a committed artifact** = `git show <commit>:<path> | shasum -a 256`. The commit is the one that last touched the path in the cited branch's history. On-disk files in sibling worktrees were hashed directly with `shasum -a 256 <path>` and cross-checked against their git blob where committed.
- **Timestamp of a committed artifact** = the git *author* timestamp of that commit, ISO-8601 with recorded offset (`2026-11-27…-05:00`, US Eastern). It is not a filesystem mtime. **Timestamp of an untracked artifact** = filesystem mtime in that worktree (§3).
- **Presence** = `HEAD` means the file is checked out in this worktree at `321e188727d82dca419181c143d700a8f66febc3`. `branch-only` means the file is a real committed blob on the named branch but is **not** in this worktree; its path, commit and hash are still verifiable from the shared object database.
- **PROVEN** = a finding is substantiated by at least one real, hashable artifact in §2 or §3, at the scope stated in the finding. A proven *absence* (e.g. "no completed report is committed") is a statement about the indexed artifacts, not a claim that no run ever happened outside this repository.
- **UNPROVEN** = no such artifact exists in the indexed repository/workspaces. All playability propositions are UNPROVEN by definition of the evidence bar in `tests/e2e-strategy/STRATEGY.md` (A01).
- An artifact being **PROVEN** never makes a game playable: strategy, template, acceptance criteria, disclaimers, reviews and mocked tests are real documents/artifacts, but the strategy (A01) explicitly rules them out as playability evidence.

## 2. Committed artifacts

### 2.1 E2E evidence, claims and review artifacts

| ID | Path | SHA-256 | Timestamp (git author) | Commit / presence | What it is (and its boundary) |
|---|---|---|---|---|---|
| A01 | `tests/e2e-strategy/STRATEGY.md` | `8eedbd66e8cf4e601f1f2b3a0bd35e077f1d75f79c647a6eafd80d7152388d30` | 2026-11-27T22:22:30-05:00 | `a3343198b3852ec6776830196a97ed5f90c072d6` / HEAD | Evidence bar: real emulator launch, deterministic input, before/after frames, fresh-session repeat. Requirements only; asserts no pass. |
| A02 | `tests/e2e-strategy/REPORT_TEMPLATE.md` | `f5243321aa42ad11b22ee56b3bcb327b614cc270d3e5d81511b837e1452dc47d` | 2026-11-27T22:22:30-05:00 | `a3343198b3852ec6776830196a97ed5f90c072d6` / HEAD | **Blank** report template. No filled run report exists anywhere in git history. |
| A03 | `docs/acceptance.md` | `7bd8a37b081bce9325cf92580718eff6fac7a91748d1a5c84ba43c03e1b682e6` | 2026-11-27T22:28:47-05:00 | `321e188727d82dca419181c143d700a8f66febc3` / HEAD | Acceptance runbook (local play, desktop/web, browser play, saves, negative cases). Procedures, not results. |
| A04 | `docs/PLATFORM-MATRIX.md` | `9923a86f358c9d20fabffa0f26eee26373b944ce1d083e4854040d9d246408c2` | 2026-11-27T22:22:30-05:00 | `a87472e37f93fff07635a67e9f3d983f11dd27ea` / HEAD | Kiri/host compatibility only; §"Playability boundary" explicitly claims no game playability. |
| A05 | `docs/PLAYER-UX.md` | `43406edcfe1f531284c5e78ff7555fd3a42de36030e60f12d5f67b58fb1de643` | 2026-11-27T22:22:30-05:00 | `fceca49ce11de05745e5cd4e33090516b13257dd` / HEAD | Contract-only; §10 gating requires real browser/real core E2E before any playability statement. |
| A06 | `docs/user-guide.md` | `6ce781b5bbcd2ef2166ddf3da4eafa70c32a0d9efb4044cc5763161d38a3b376` | 2026-11-27T22:22:30-05:00 | `90584c380fe949141dda1cc552d3a977ac46b99d` / HEAD | States no E2E launch/input/display was performed and playability is not claimed. |
| A07 | `docs/GAMECOMPOSER-SPEC.md` | `43daeaaf35e3286c873e6dff5bdb77ef818522a2bda080d44dd9d64e9bd592a4` | 2026-11-27T22:22:30-05:00 | `5b363c14a2ffc950707d72e395598f5ad501b394` / HEAD | §8 records emulator/game launch, input, display as `UNKNOWN` with no E2E pass record. |
| A08 | `docs/REVIEW-NOTES.md` | `3e97677c093a4740826639023e8b468bcf96b527ab2f35c9f6c4dc6690d34132` | 2026-11-27T22:22:30-05:00 | `914d1a0e8f00fbbf921e7bfb5fbe36e1acaf5d27` / HEAD | Item-159 integration review; R1 = "No E2E pass record exists for any emulator/game pair." |
| A09 | `README.md` | `ecf6cc0daa5e4e1dc7cb285dc636e1fa3617434640bbfbb04b7eceea4baa871f` | 2026-11-27T22:28:47-05:00 | `321e188727d82dca419181c143d700a8f66febc3` / HEAD | Line 7 calls the lifecycle, NES example and SDK scaffold "Working"; no run record accompanies it. |
| A15 | `docs/E2E-INDEPENDENT-REVIEW.md` | `cb5bd152a88fb2e304bf86413676d8d5cec92ae7bab95c6337b7d6fd8d3ccc73` | 2026-11-27T22:37:57-05:00 | `7a133186e14538173e420bfa981232f61b359a0f` / branch-only (`EnzoVezzaro/gc2-codex-e2ereview`) | Independent claim-by-claim review; disposition "UNVERIFIED for playable E2E". On-disk copy in that worktree hashes identically. |
| A16 | `docs/OVERALL-REVIEW.md` | `ce7e6f834ee93107f68f7a429358d0c8404eb7166c4882eb985ac6bd2e6650ff` | 2026-11-27T22:39:04-05:00 | `4c9684fccbad7ca2094bfe81161e2d9f9ecaef9f` / branch-only (`EnzoVezzaro/gc2-codex-review`) | Records a live local CLI/Kiri + HTTP smoke pass; self-labels it "runtime and asset-delivery smoke pass, not proof that a browser rendered the game". No raw HTTP log or frame attached. |
| A17 | `docs/E2E-CONSOLIDATED.md` | `bdb0ab5d5b49f09eafc558ced6779f26656cec358df616b237115266afb0535c` | 2026-11-27T22:49:03-05:00 | `fd24a24b6443e45747a7e0d25e509cac1ec47e1b` / branch-only (`EnzoVezzaro/gc2-hy4-review`) | H3 consolidation: C01–C18 PASS/FAIL/INCONCLUSIVE table and shadow-evidence inventory. Documentary review, not a run. |

### 2.2 Supporting artifacts referenced by E2E findings (not playability evidence)

| ID | Path | SHA-256 | Timestamp (git author) | Commit / presence | Relevance |
|---|---|---|---|---|---|
| A10 | `gamecomposer/runtime.py` | `94c47802a48659d3cd4b6e061ab4f1139e389e03255c9a1fdf88d55d4b638c6a` | 2026-11-27T22:28:47-05:00 | `321e188727d82dca419181c143d700a8f66febc3` / HEAD | `_run_service` (lines 260–276) returns `started` without requiring a running/healthy state. Source inspection only. |
| A11 | `examples/nes/gamecomposer.yml` | `3bd9ddc5bc364b7f8f585dc328a45f58ecbb047a3a9de73aca9bf86a95e67b32` | 2026-11-27T22:28:47-05:00 | `321e188727d82dca419181c143d700a8f66febc3` / HEAD | Declares remote game SHA `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` and URL source. |
| A12 | `examples/nes/green.nes` | `ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33` | 2026-11-27T22:28:47-05:00 | `321e188727d82dca419181c143d700a8f66febc3` / HEAD | Committed ROM placeholder, 24,592 bytes; **does not match** A11's declared SHA or the 40,976-byte reviewed ROM. |
| A13 | `examples/nes/image/player.html` | `757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97` | 2026-11-27T22:28:47-05:00 | `321e188727d82dca419181c143d700a8f66febc3` / HEAD | Constructs JSNES only after a user click; no committed rendered frame or input response. |
| A14 | `examples/nes/image/jsnes.min.js` | `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e` | 2026-11-27T22:28:47-05:00 | `321e188727d82dca419181c143d700a8f66febc3` / HEAD | Vendored JSNES; does not match A11's emulator SHA and is not copied by the Dockerfile. Not the loaded emulator. |
| A18 | `docs/SECURITY-INDEPENDENT-REVIEW.md` | `a707846b16f0913865a5e555f59094b34b2b8eeae6709e882424ea4745f19596` | 2026-11-27T22:37:33-05:00 | `ec721ed83e3d09340bbc09f1854d0e32429d7c45` / branch-only (`EnzoVezzaro/gc2-codex-secreview`) | Source-only security review; included to show no playability claim is attached to it. |
| A19 | `tests/schema/README.md` | `9515cb01687abfd95b85c4b47e4c413d71fb840705d35c119e7a55bc87606230` | 2026-11-27T22:48:33-05:00 | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` / branch-only (`EnzoVezzaro/gc2-hy4-schema`) | Real run evidence for **schema** (H7), explicitly excluding URL fetch, Kiri launch and playability. Boundary reference for H9. |
| A20 | `tests/schema/validation-run.log` | `4e2b12f28b454619c2c8cab512f90a47aba2b64aeceb086f140b5453485ae954` | 2026-11-27T22:48:33-05:00 | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` / branch-only | Raw stdout/stderr + exit code for schema validation (3/3 pass). Not an E2E run. |
| A21 | `tests/schema/pytest-run.log` | `b0c66417c31ef0f603e6b2fb888ce397b076b017cb7e477278c0d5e5572dfe31` | 2026-11-27T22:48:33-05:00 | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` / branch-only | Pytest cross-check (2 passed). Not an E2E run. |
| A22 | `tests/schema/core-load-run.log` | `525f6afef9819c666b3d1ad3d273c28b2374e2098a647c923d29f31618e67b8b` | 2026-11-27T22:48:33-05:00 | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` / branch-only | Package-loader cross-check. Not an E2E run. |
| A23 | `tests/schema/negative-control-run.log` | `ceffda459328bffadd4962fac83ea013e85c443e2033965f12c3dcec07448dfb` | 2026-11-27T22:48:33-05:00 | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` / branch-only | Negative control (2 expected errors). Not an E2E run. |
| A24 | `sdk/test/sdk.test.mjs` | `5dbcf2b9ec36233e5bf2f314f3f34d82f111a1f34903b2c5fbc13e5ef3926c3f` | 2026-11-27T22:36:03-05:00 | `c52804deb6b552d529a6b5c2479426541b8fc7b6` / branch-only (`EnzoVezzaro/gc2-codex-sdk`) | Mocked transport; config parsing and `up`/`down`/`status` forwarding only. |
| A25 | `tests/python-sdk/test_lifecycle_contract.py` | `cf4fb58f0eeed2ca2813715b5b50b112bbae0462683446149f3aea7571f5e669` | 2026-11-27T22:36:37-05:00 | `770a9a460877bcb80290b30f700a04cb62961a73` / branch-only (`EnzoVezzaro/gc2-codex-python`) | `unittest.mock.patch` replaces runtime invoke/execute; no runtime launched. |
| A26 | `desktop/test/contract-adapter.test.cjs` | `718751135403012d499988af7810597300fddfe2c84c740ebaf521a57a4c22bc` | 2026-11-27T22:39:20-05:00 | `d6d47f992b5bb0d64eaa1b9eff384b27e85d94b6` / branch-only (`EnzoVezzaro/gc2-codex-desktop-2`) | Contract adapter wiring test; no live desktop UI or game render. |
| A27 | `desktop/docs/review-note.md` | `2129d46ae62df88eecceb5bbe2b3803e46f77aeedaeb3dfdbf473b0422b92f52` | 2026-11-27T22:39:20-05:00 | `d6d47f992b5bb0d64eaa1b9eff384b27e85d94b6` / branch-only | Describes the Electron shell as unverified. |

## 3. Uncommitted, on-disk E2E-like artifacts (excluded from proof)

These files exist outside git in the sibling worktree `EnzoVezzaro/gc-snes-hy4-e2e` (`321e188…`). They are real files with real hashes and mtimes, but **untracked**: no committed document cites them, none has an input timestamp or emulator identity, and three of the four are byte-identical. They are indexed for audit and are explicitly **not** playability evidence.

| ID | Path (worktree-relative) | SHA-256 | Timestamp (filesystem mtime) | Size | Observation |
|---|---|---|---|---|---|
| U01 | `examples/snes/evidence/preview-after-start.png` | `4a19465c02de336fee26883bf7559bad9b327b164e7fccac77a0663e04e71c1e` | 2026-11-27T22:40:15-05:00 | 20,834 B | Byte-identical to U02/U03. No response delta vs "before". |
| U02 | `examples/snes/evidence/_probe-before.png` | `4a19465c02de336fee26883bf7559bad9b327b164e7fccac77a0663e04e71c1e` | 2026-11-27T22:41:10-05:00 | 20,834 B | Same bytes as U01/U03 ("before" capture). |
| U03 | `examples/snes/evidence/_probe-after-right.png` | `4a19465c02de336fee26883bf7559bad9b327b164e7fccac77a0663e04e71c1e` | 2026-11-27T22:41:10-05:00 | 20,834 B | Same bytes as U01/U02 ("after" capture) — no visible change tied to input. |
| U04 | `examples/snes/evidence/_headed-debug.png` | `e16752079f57527ed9d864f98132c7a9a0ee1e1661bc601b2029588fcf1f260c` | 2026-11-27T22:47:32-05:00 | 33,622 B | Distinct bytes, but a single debug capture; no paired before/after, input timestamp, or emulator identity. Not indexed by A17. |

**Zero real artifacts exist** for these required evidence classes: a filled `REPORT_TEMPLATE.md`, raw launch logs, emulator name/version/source, loaded-artifact acceptance state, deterministic input press/release timestamps with delivery acknowledgement, timestamped before/after frame pairs with distinct SHA-256, a state signal, a fresh-session repeat, and any tracked image/video blob in `git rev-list --all`. All are **UNPROVEN**.

## 4. Findings — PROVEN / UNPROVEN

Findings are stated as propositions about the indexed artifacts. **PROVEN** = the proposition is established by the cited artifact(s) at the stated scope. **UNPROVEN** = no indexed artifact establishes it. Cross-references `C01–C18` are the IDs in A17; `E1/E2` are from A16; `R1/R4` are from A08.

| ID | Finding / proposition | Status | Basis in index | Boundary |
|---|---|---|---|---|
| F01 | A completed emulator E2E run report exists in the committed tree. (C06, E1, R1) | **UNPROVEN** | A02 is blank; no report in any revision | The proximate reason playability cannot be promoted. |
| F02 | Timestamped before/after display frames with SHA-256 are committed. (C06, E1) | **UNPROVEN** | No image/video blob in git history; U01–U04 are untracked | U01–U03 are byte-identical; U04 is unpaired. |
| F03 | A real emulator was identified and shown to have loaded the generated artifact. (C10) | **UNPROVEN** | §3 absence | A13 is source, A16's container start is not a game launch. |
| F04 | Deterministic real input was delivered with timestamps and acknowledgement. (C10) | **UNPROVEN** | §3 absence | No input channel record exists. |
| F05 | A fresh-session repeat (launch → input → frames, session 2) was executed. (C05/C06) | **UNPROVEN** | A01 requires it; A02's session-2 fields are empty | — |
| F06 | The untracked SNES captures prove a visible in-game response to input. | **UNPROVEN** | U01/U02/U03 share one SHA; U04 unpaired | Excluded from proof because untracked and uncited. |
| F07 | README's "Working" list constitutes playability evidence. (C01, C07) | **UNPROVEN** | A09 text only; A08/A15 reject the reading | "Working" is implementation wording, not a run. |
| F08 | The SNES browser player (EmulatorJS) responds to controller input. (C02) | **UNPROVEN** | Player source only; no frame/input artifact | Naming a library is not evidence of a core response. |
| F09 | macOS Kiri engine compatibility is locally evidenced with an explicit no-playability boundary. (C03) | **PROVEN** | A04 §"Playability boundary"; A08's re-run narrative | Container-service scope only; never game playability. |
| F10 | Windows/Linux `SUPPORTED` is locally proven. (R4) | **UNPROVEN** | A04 marks it vendor-inferred; A08 records vendor URLs unreachable | Not a contradiction of the row, only of the evidence tier. |
| F11 | Spec, user guide and player UX withhold playability claims and gate them on real-browser/real-core E2E. (C04) | **PROVEN** | A05, A06, A07 disclaimers and §10 claims policy | Documented policy, not scenario execution. |
| F12 | E2E pass criteria are defined (launch → input → display → repeat). (C05) | **PROVEN** | A01, A02, A03 | Requirements/blank template only. |
| F13 | The independent E2E review correctly records "UNVERIFIED for playable E2E". (C08) | **PROVEN** | A15 (`cb5bd15…`) | A review finding, not a run. |
| F14 | The overall review's live CLI/Kiri and HTTP-200 smoke pass occurred as reported. (C09) | **UNPROVEN** | A16 is a committed narrative; no raw HTTP log or frame attached | The *report's presence* is PROVEN (A16); the *live event* cannot be re-verified here, and A16 self-limits it to delivery. |
| F15 | A browser rendered the game and responded to deterministic input (actual playability). (C10, E1) | **UNPROVEN** | §3 absence; A13 constructs JSNES only after a click | No emulator identity, input timestamp or frame pair exists. |
| F16 | SDK contract tests cover config parsing and lifecycle dispatch. (C11, C12) | **PROVEN** | A24, A25 | Contract-level; mocked transports, explicitly not playability evidence (A05 §10). |
| F17 | Static checks, HTTP 200, mocked tests, a served page or a process/container start establish playability. (C16) | **UNPROVEN** | A01 evidence bar; A15/A16/A17 all reject this | The evidence bar rules out exactly these as proof. |
| F18 | Autonomous animation / attract mode establishes playability. (C17) | **UNPROVEN** | No frame/video blob anywhere in git (§3) | No committed autoplay observation exists; bar requires deterministic tied input. |
| F19 | The committed NES ROM matches the manifest's declared SHA-256. (C18) | **UNPROVEN** | A12 `ee1977…` (24,592 B) vs A11 declared `051224…` (40,976 B in A16) | Artifact chain is broken; the matching hash in A16 belongs to a fetched remote asset with no committed bytes. |
| F20 | `runtime._run_service` reports `started` without requiring a running/healthy container. (E2) | **PROVEN** | A10 lines 260–276 | Source-inspected defect; not a live E2E observation. |
| F21 | Real raw run logs exist for schema validation (H7) but none exist for E2E (H9). | **PROVEN** | A19–A23 present; §3 E2E classes absent | Shows the index can identify real logs; none are E2E. |
| F22 | Desktop/web play, gamepad, audio, saves, reconnect and blur/visibility scenarios are evidenced. (A03 §"Desktop and web"; A05 §10.1) | **UNPROVEN** | A26/A27 are code/review only; §3 absence | No scenario report, measurement or capture is committed. |

## 5. Reproduction

Run from this repository root (`321e188727d82dca419181c143d700a8f66febc3`):

```sh
# inventory: only the strategy and the blank template exist as committed E2E files
git ls-tree -r --name-only HEAD | grep -iE '(^|/)(E2E|REPORT|.*evidence|.*frame|.*capture)'
git rev-list --objects --all | grep -iE '\.(png|jpe?g|gif|webp|mp4|webm)$'   # empty

# committed artifact hashes (examples; A01/A02/A15/A16/A17/A12)
for spec in \
  'HEAD:tests/e2e-strategy/STRATEGY.md' \
  'HEAD:tests/e2e-strategy/REPORT_TEMPLATE.md' \
  '7a133186:docs/E2E-INDEPENDENT-REVIEW.md' \
  '4c9684fc:docs/OVERALL-REVIEW.md' \
  'fd24a24b:docs/E2E-CONSOLIDATED.md' \
  'HEAD:examples/nes/green.nes'; do
  git cat-file -p "$spec" | shasum -a 256
done

# untracked captures (owned by a different worktree; not committed here)
shasum -a 256 /Users/mac/orca/workspaces/game-composer/gc-snes-hy4-e2e/examples/snes/evidence/*.png
stat -f '%N %Sm' -t '%Y-%m-%dT%H:%M:%S%z' /Users/mac/orca/workspaces/game-composer/gc-snes-hy4-e2e/examples/snes/evidence/*.png

# manifest vs committed ROM
git show HEAD:examples/nes/gamecomposer.yml | grep -n sha256
```

## 6. Bottom line

The repository contains **real** E2E strategy, acceptance, review and consolidation artifacts (A01–A09, A15–A17), real schema run logs (A19–A23), and four untracked captures (U01–U04) — all hashed and timestamped above. It contains **no** completed E2E report, raw launch/input log, emulator identity record, or before/after frame pair. Every finding that asserts playability or a successful launch→input→display→repeat path is **UNPROVEN**; the findings that assert those artifacts are missing, and the bounded documentation/defect findings, are **PROVEN**. Nothing here upgrades a static check, HTTP response, mocked test, container start or identical PNG into a playability claim. No push, merge or deploy was performed.
