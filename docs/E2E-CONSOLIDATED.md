# Consolidated E2E Evidence Review — Game Composer (Item 159 / H3)

**Author:** closeout worker `hy4` (this worktree only).
**Ownership:** this file is the only file authored here. No product source was edited; no push, merge, or deploy was performed; no live E2E session was launched by this consolidation.

## Scope and method

This document independently collects the **committed** evidence produced by the parallel workers and checks one question: does any playability claim rest on static checks, a served page, mocked unit tests, a process/container start, or autonomous animation instead of real launch → input → display → repeat proof?

- **Evidence bar** (from `tests/e2e-strategy/STRATEGY.md`, commit `321e188727d82dca419181c143d700a8f66febc3`): source inspection, successful generation, mocked emulator APIs, static screenshots, and a process that merely starts **do not prove playability**. `tests/e2e-strategy/REPORT_TEMPLATE.md` requires emulator identity, input timestamps, before/after frames with SHA-256, and a fresh-session repeat.
- **Verification performed here:** read each worker's committed artifact at its exact commit, re-ran read-only inventory commands against the git object database, and compared claims with the bar above. Verification is documentary/inventory-level; where a worker asserts a historical live run without attached raw logs, this review marks the *event* INCONCLUSIVE rather than inheriting the assertion.
- **Status semantics:** `PASS` = claim substantiated at the stated scope by committed evidence checked here; `FAIL` = claim contradicted by committed evidence or by the documented evidence bar; `INCONCLUSIVE` = claim cannot be decided from committed evidence (missing or insufficient artifacts).

## Baseline revisions

| Role | Commit (full SHA) | Evidence path(s) |
|---|---|---|
| Integrated tree / baseline | `321e188727d82dca419181c143d700a8f66febc3` | `README.md`, `docs/acceptance.md`, `docs/GAMECOMPOSER-SPEC.md`, `docs/PLATFORM-MATRIX.md`, `docs/PLAYER-UX.md`, `docs/user-guide.md`, `tests/e2e-strategy/STRATEGY.md`, `tests/e2e-strategy/REPORT_TEMPLATE.md`, `examples/nes/image/player.html`, `examples/snes/image/player.html` |
| E2E strategy worker | `a3343198b3852ec6776830196a97ed5f90c072d6` | `tests/e2e-strategy/STRATEGY.md`, `tests/e2e-strategy/REPORT_TEMPLATE.md` |
| Schema worker | `5b363c14a2ffc950707d72e395598f5ad501b394` | `docs/GAMECOMPOSER-SPEC.md` |
| Player-UX worker | `fceca49ce11de05745e5cd4e33090516b13257dd` | `docs/PLAYER-UX.md` |
| Platform worker | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `docs/PLATFORM-MATRIX.md` |
| Docs worker | `90584c380fe949141dda1cc552d3a977ac46b99d` | `README.md`, `docs/user-guide.md` |
| Review worker (item 159) | `914d1a0e8f00fbbf921e7bfb5fbe36e1acaf5d27` | `docs/REVIEW-NOTES.md` |
| Independent E2E claims review | `7a133186e14538173e420bfa981232f61b359a0f` | `docs/E2E-INDEPENDENT-REVIEW.md` |
| Overall E2E + security review | `4c9684fccbad7ca2094bfe81161e2d9f9ecaef9f` | `docs/OVERALL-REVIEW.md` |
| Independent security review | `ec721ed83e3d09340bbc09f1854d0e32429d7c45` | `docs/SECURITY-INDEPENDENT-REVIEW.md` |
| Python SDK test worker | `770a9a460877bcb80290b30f700a04cb62961a73` | `tests/python-sdk/test_lifecycle_contract.py` |
| TypeScript SDK test worker | `c52804deb6b552d529a6b5c2479426541b8fc7b6` | `sdk/test/sdk.test.mjs` |
| CLI hardening worker | `e1d0dcbc01c4b1977d446158b5c361dcfd28c6e0` | `gamecomposer/core.py`, `gamecomposer/runtime.py` |
| Desktop worker | `d6d47f992b5bb0d64eaa1b9eff384b27e85d94b6` | `desktop/src/contract-adapter.cjs`, `desktop/test/contract-adapter.test.cjs`, `desktop/docs/review-note.md` |

## Consolidated PASS / FAIL / INCONCLUSIVE table

| ID | Claim under review | Committed evidence (SHA : path) | Independent verification here | Status | Boundary / reason |
|---|---|---|---|---|---|
| C01 | "Python CLI manifest validation, SHA-256 checked URL downloads, Kiri lifecycle, a browser-based NES example, and a TypeScript SDK scaffold are **Working**" (`README.md` line 7) | `321e188727d82dca419181c143d700a8f66febc3:README.md` | `git show 321e188:README.md \| grep -n -i 'Working'` finds the line; no run record accompanies it. Independent E2E review at `7a13318` rates it UNVERIFIED. | **INCONCLUSIVE** | Presence of source/manifests establishes an implementation path, not that a real emulator loaded a game, took input, or rendered a state. |
| C02 | SNES example offers an interactive local browser player with video/audio/controller input via EmulatorJS | `321e188727d82dca419181c143d700a8f66febc3:README.md` (line 29), `examples/snes/README.md`, `examples/snes/image/player.html`; contract-only wording at `fceca49ce11de05745e5cd4e33090516b13257dd:docs/PLAYER-UX.md` | Read the player page and docs: browser assets and a fixed route table are present; no input event, frame pair, or emulator identity is committed. | **INCONCLUSIVE** | `examples/snes/image/player.html` delegates to EmulatorJS; naming the library is not evidence that input reached a core or that the display changed. |
| C03 | Kiri engine/host compatibility (macOS) is locally evidenced, with an explicit "no playability" boundary | `321e188727d82dca419181c143d700a8f66febc3:docs/PLATFORM-MATRIX.md` §"Playability boundary"; `914d1a0e8f00fbbf921e7bfb5fbe36e1acaf5d27:docs/REVIEW-NOTES.md` | The boundary text and the review's re-run of `kiri version` / `kiri ps` are present as committed narrative; the matrix itself states a container start proves only container service. | **PASS** (bounded) | Scoped to Kiri/container service. The same document refuses to infer game playability; do not lift `SUPPORTED` out of that scope. |
| C04 | Spec, user guide, and player UX explicitly withhold playability claims and gate them on real-browser/real-core E2E | `321e188727d82dca419181c143d700a8f66febc3:docs/GAMECOMPOSER-SPEC.md` (§5, §8), `docs/user-guide.md` (lines 5, 185, 190), `docs/PLAYER-UX.md` §10; authors: `5b363c14a2ffc950707d72e395598f5ad501b394`, `90584c380fe949141dda1cc552d3a977ac46b99d`, `fceca49ce11de05745e5cd4e33090516b13257dd` | Verified by committed text: disclaimers, `UNKNOWN` labels, and the §10 claims policy are present in each artifact. | **PASS** | Verified as a documented claims policy, not as scenario execution. |
| C05 | E2E pass criteria (launch → input → display → fresh-session repeat) are defined | `a3343198b3852ec6776830196a97ed5f90c072d6:tests/e2e-strategy/STRATEGY.md`, `tests/e2e-strategy/REPORT_TEMPLATE.md`; `321e188727d82dca419181c143d700a8f66febc3:docs/acceptance.md` | Read both files at the cited commits; the template has fields for emulator identity, input timestamps, before/after SHA-256, and session 2 repeat. | **PASS** | Requirements only. A template is not a run. |
| C06 | A **completed** E2E report with real before/after frames exists in the committed tree | claimed prerequisite for C01/C02 | `git ls-tree -r --name-only 321e188 \| grep -iE '(REPORT\|E2E\|evidence\|frame\|capture\|\.png$)'` returns only `STRATEGY.md` and the **blank** `REPORT_TEMPLATE.md`; no image/video blob is tracked anywhere in `git rev-list --all`. Both independent reviews (C08, C09) reach the same finding. | **FAIL** | The claim is contradicted by the repository inventory. This is the proximate reason C01/C02 and C10 remain INCONCLUSIVE. |
| C07 | README/`user-guide` "intended behavior" and platform-matrix `SUPPORTED` are playability evidence | `90584c380fe949141dda1cc552d3a977ac46b99d:README.md`, `docs/user-guide.md`; `a87472e37f93fff07635a67e9f3d983f11dd27ea:docs/PLATFORM-MATRIX.md` | Cross-checked the flagged wording against `914d1a0e8f00fbbf921e7bfb5fbe36e1acaf5d27:docs/REVIEW-NOTES.md` R1/R4, which explicitly warns against this reading. | **FAIL** | Aspirational/compatibility wording is contract-level; quoting it as playability contradicts the docs' own disclaimers. |
| C08 | Independent E2E claims review correctly finds no playable E2E evidence | `7a133186e14538173e420bfa981232f61b359a0f:docs/E2E-INDEPENDENT-REVIEW.md` | Read the full review; its claim table, five-part evidence bar, and reproduction commands match the inventories rerun here. It records "UNVERIFIED for playable E2E." | **PASS** | The review is correctly bounded; it upgrades nothing from static checks to playability. |
| C09 | Overall review's live local smoke: NES service built/started on Kiri and player, JSNES asset, ROM, and license returned HTTP 200; ROM hash matched the manifest | `4c9684fccbad7ca2094bfe81161e2d9f9ecaef9f:docs/OVERALL-REVIEW.md` | The report is committed and internally consistent with the manifest's declared SHA-256 `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` (`321e188:gamecomposer.yml`); no raw HTTP log, frame, or emulator-state artifact is attached to the commit, so the *live event* cannot be re-verified here. | **INCONCLUSIVE** (live event); report presence **PASS** | Even taken at face value the review labels itself a "runtime and asset-delivery smoke pass," not rendered gameplay, input response, audio, gamepad, or save/restore. |
| C10 | A browser rendered the game and responded to deterministic input (actual playability) | nearest committed material: `321e188727d82dca419181c143d700a8f66febc3:examples/nes/image/player.html`, `examples/snes/image/player.html`; `4c9684fccbad7ca2094bfe81161e2d9f9ecaef9f:docs/OVERALL-REVIEW.md` E1 | No committed emulator identity, input timestamp, before/after frame pair, or state signal. `player.html` constructs JSNES only after a user click; `requestAnimationFrame` there polls the controller, it does not evidence a rendered response. | **INCONCLUSIVE** | The overall review's E1 gate still stands: gameplay is INCONCLUSIVE until a report with frames and hashes is produced. |
| C11 | TypeScript SDK contract tests cover config parsing and lifecycle operation forwarding | `c52804deb6b552d529a6b5c2479426541b8fc7b6:sdk/test/sdk.test.mjs` | Read the assertions: they check parse errors, frozen config, and a fake transport that records `up`/`down`/`status` calls. | **PASS** (contract-level) | Mocked transport (`git show c52804d:sdk/test/sdk.test.mjs` lines 40-76). Unit tests of message mapping are explicitly **not** playability evidence per `docs/PLAYER-UX.md` §10. |
| C12 | Python SDK lifecycle entry points dispatch `up`/`status`/`down` correctly | `770a9a460877bcb80290b30f700a04cb62961a73:tests/python-sdk/test_lifecycle_contract.py` | Read the tests: `unittest.mock.patch` replaces `gamecomposer.runtime.invoke` and `gamecomposer.sdk.execute`; no runtime is launched. | **PASS** (contract-level) | Dispatch contract only; no emulator, input, or display involved. |
| C13 | Security review and CLI redirect hardening are committed and statically grounded | `ec721ed83e3d09340bbc09f1854d0e32429d7c45:docs/SECURITY-INDEPENDENT-REVIEW.md`; `e1d0dcbc01c4b1977d446158b5c361dcfd28c6e0:gamecomposer/core.py`, `gamecomposer/runtime.py` | Read both review and diff; the review states it is source-only with no runtime launched, and the hardening commit changes URL validation/redirect handling. | **PASS** (static finding/fix) | No playability claim is attached to either artifact; neither constitutes a live assessment. |
| C14 | Desktop shell is wired to the shared Game Composer API | `d6d47f992b5bb0d64eaa1b9eff384b27e85d94b6:desktop/src/contract-adapter.cjs`, `desktop/test/contract-adapter.test.cjs`, `desktop/docs/review-note.md` | Read the diff: adapter and a 24-line contract-adapter test were added; no live desktop UI session or game render is committed. | **PASS** (code wiring); playability **INCONCLUSIVE** | The review note still describes the UI as unverified; code wiring is not a play session. |
| C15 | Integration review correctly classifies the product as specified, not demonstrated (R1: no E2E pass record) | `914d1a0e8f00fbbf921e7bfb5fbe36e1acaf5d27:docs/REVIEW-NOTES.md` | Read the full note including R1, R5-R7 and the "Gate before a playability claim" section; it matches the inventory rerun here. | **PASS** | Independently corroborated by C06. |
| C16 | **Any** valid playability claim is established by static checks (source inspection, HTTP 200, mocked unit tests, a served page, or a container/process start) | `321e188727d82dca419181c143d700a8f66febc3:tests/e2e-strategy/STRATEGY.md`; `4c9684fccbad7ca2094bfe81161e2d9f9ecaef9f:docs/OVERALL-REVIEW.md` §Verdict/E1; `7a133186e14538173e420bfa981232f61b359a0f:docs/E2E-INDEPENDENT-REVIEW.md` §Evidence bar | Checked every committed artifact that touches playability (C01-C15): each is a static check, a bounded smoke pass, a mocked test, or an explicit disclaimer. The evidence bar document rejects exactly these as proof. | **FAIL** | Proposition is false: static checks are prerequisites, not playability proof. This is the explicit answer to the task's static-check question. |
| C17 | **Any** valid playability claim is established by autonomous animation / attract-mode / self-changing frames without deterministic real input | committed tree contains no frame or video blob (C06); nearest frame-like artifacts are listed under "Uncommitted shadow evidence" below | Searched all refs for tracked images/video and for input/frame evidence; none exists. No committed artifact describes an autoplay/attract-mode observation. | **FAIL** | Proposition is false: there is no committed autonomous-animation evidence to lean on, and the bar requires deterministic input with a tied visible response in a real core (C05/C08). |
| C18 | The committed NES game artifact matches the manifest's declared SHA-256 (artifact-chain prerequisite for a playability claim) | `321e188727d82dca419181c143d700a8f66febc3:gamecomposer.yml` (declared `sha256: 05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3`, remote URL) vs `321e188727d82dca419181c143d700a8f66febc3:examples/nes/green.nes` | `git cat-file -p 321e188:examples/nes/green.nes \| shasum -a 256` yields `ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33` (24,592 bytes), not the declared value; the reviewed ROM hash in C09 belongs to the URL download, not to any committed artifact. | **FAIL** | The checked-in ROM is a placeholder and does not match the manifest. It cannot anchor a playability claim; even the smoke review's matching hash was for a fetched remote asset with no committed raw bytes. |

## Static-check / autonomous-animation boundary check — conclusion

**No playability claim passes.** Every committed item that could be read as a playability claim is either (a) aspirational wording about a documented "Working" surface (C01, C02, C07), (b) a bounded Kiri/HTTP/delivery smoke pass whose own authors refuse to upgrade it (C03, C09, C10), (c) a mocked unit test of contract dispatch (C11, C12), or (d) an explicit refusal with an evidence bar (C04, C05, C08, C15). The proposition that a playability claim rests on static checks is **FAIL** (C16); the proposition that one rests on autonomous animation is **FAIL** (C17), because no such committed artifact exists and the bar demands deterministic input tied to a visible response. The only correct status for actual playability, given committed evidence, is **INCONCLUSIVE** (C01, C02, C10), with the existence of a completed report marked **FAIL** (C06) and the committed artifact chain broken (C18).

Bounded, non-playability assertions (C03, C04, C05, C08, C11-C15) are **PASS** at their stated scope and should remain publishable as such.

## Uncommitted shadow evidence — excluded, recorded for audit

A sibling worktree (`gc-snes-hy4-e2e`, branch `EnzoVezzaro/gc-snes-hy4-e2e`, HEAD `321e188727d82dca419181c143d700a8f66febc3`) contains three **untracked** PNG captures under `examples/snes/evidence/`:

| Path (worktree-relative) | SHA-256 | Observation |
|---|---|---|
| `_probe-before.png` | `4a19465c02de336fee26883bf7559bad9b327b164e7fccac77a0663e04e71c1e` | Identical to both other captures. |
| `preview-after-start.png` | `4a19465c02de336fee26883bf7559bad9b327b164e7fccac77a0663e04e71c1e` | Byte-identical to the "before" capture. |
| `_probe-after-right.png` | `4a19465c02de336fee26883bf7559bad9b327b164e7fccac77a0663e04e71c1e` | Byte-identical to the "before" capture. |

These files are **not committed** and are therefore excluded from the PASS/FAIL/INCONCLUSIVE table. They are recorded here because they are the only frame-like artifacts anywhere in the workspaces: all three share one SHA-256, so there is no before/after difference and no visible in-game response to input. They would fail the C05 evidence bar even if committed (static capture, no input-response delta, no timestamped pair, no emulator identity). No claim in any committed document cites them.

## Reproduction commands (run from repository root)

```sh
git rev-parse 321e188^{commit}
git ls-tree -r --name-only 321e188 | grep -iE '(^|/)(REPORT|E2E|.*evidence|.*frame|.*capture)'
git ls-tree -r --name-only 321e188 | grep -iE '\.(png|jpe?g|gif|webp|mp4|webm)$'    # empty
git show 321e188:README.md | grep -n -i -E 'Working:|browser-based NES example|gamecompose.*up'
git show 7a133186e14538173e420bfa981232f61b359a0f:docs/E2E-INDEPENDENT-REVIEW.md
git show 4c9684fccbad7ca2094bfe81161e2d9f9ecaef9f:docs/OVERALL-REVIEW.md
git show 914d1a0e8f00fbbf921e7bfb5fbe36e1acaf5d27:docs/REVIEW-NOTES.md
git show c52804deb6b552d529a6b5c2479426541b8fc7b6:sdk/test/sdk.test.mjs
git show 770a9a460877bcb80290b30f700a04cb62961a73:tests/python-sdk/test_lifecycle_contract.py
git cat-file -p 321e188:examples/nes/green.nes | shasum -a 256       # ee1977..., not the manifest's 051224...
shasum -a 256 /Users/mac/orca/workspaces/game-composer/gc-snes-hy4-e2e/examples/snes/evidence/*.png
```

## Remaining work (not done here)

- A real E2E run per `tests/e2e-strategy/REPORT_TEMPLATE.md` for a named game/core/browser/host matrix, with raw logs, input timestamps, two distinct timestamped frames with SHA-256, and a fresh-session repeat, is still required before any playability claim can move to PASS.
- This consolidation did not re-run a live launch/browser session, did not edit source, and did not push, merge, or deploy anything.
