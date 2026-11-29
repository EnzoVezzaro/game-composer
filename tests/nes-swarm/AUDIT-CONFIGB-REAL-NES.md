# SWARM H3 — independent audit: NES Config B host-local narrow PASS and the real mike42 game (SHA `0512245…`)

**Owner:** this worktree only; the only files authored here are under `tests/nes-swarm/`.
**Audit type:** documentary + git-object/hash verification against `main`. **No live browser run, no Kiri command, no Kiri restart, no push, no merge.**
**Baseline:** `main` = `536879a08b8150d77bed6e16ddfe53f9960bbc41` ("docs: record current Game Composer closeout", 2026-11-28T06:54:20-05:00). `origin/main` was not fetched; no remote state was changed.

## 0. Headline verdict

| Question | Answer |
|---|---|
| Is the NES config B **host-local narrow PASS** backed by committed, hash-linked evidence on `main`? | **PROVEN at its stated narrow scope** (host-local browser, shipped player + committed JSNES + real pinned game, two fresh sessions, held keys, recognisable input-correlated frame change). |
| Is the real mike42 game (`05122457672f…`) actually committed on `main` with the declared bytes? | **PROVEN** by independent re-hash of the main blob (40,976 B, SHA-256 `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3`). |
| Is **Kiri product-path** playability proven? | **UNPROVEN — explicitly not claimed.** No successful `gamecompose up`/container path; the Kiri builder diagnostic is INCONCLUSIVE and the closeout records a bounded `up` timeout. |
| Is overall NES/SNES playability, cross-host support, gamepad/audio/save, or the full `docs/PLAYER-UX.md` §10 gate proven? | **UNPROVEN.** The narrow PASS does not lift any of these. |

## 1. Scope, method, and evidence bar

- **Claim under audit 1:** `examples/nes/CONFIG-B-PLAYABILITY.md` — "PASS, within the narrow scope stated in §9" (commit `6fc397a574d40ed51e9a45402c5b217341ad243c`, integrated into `main` by merge `bc084daa2a3ee9fc4696167eeab78bd07151b3a8`).
- **Claim under audit 2:** `examples/nes/REAL-GAME-PLAYABILITY.md` — "PASS, within the narrow scope below" (commit `250897e881066f106d3d5abfc5e3c3f43617c5f5`, token-redaction follow-up `f98cded55177dda88f3aa5719493344c28e17ae2`, integrated by merge `1afd5dad11827fdb60ba981ee92c57b081f5c6b5`).
- **Method used here:** read the report text and machine artifacts from the `main` object database (`git show main:<path>`), re-hash blobs with `shasum -a 256`, check internal hash links (manifest pins → committed bytes → served bytes → captured frames → analysis → gate verdict), check ancestry of the cited commits, and scan text artifacts for token patterns. This audit **did not re-run** Playwright/Chromium or any Kiri/container command; it verifies what is *committed*, not that a historical live run can be replayed offline.
- **Evidence bar applied:** `tests/e2e-strategy/STRATEGY.md` (`321e188…`) requires identified emulator, recorded exact artifact + checksum, real input with timestamps, before/after display captures with SHA-256, a response distinguishable from autonomous animation, and a fresh-session repeat. `docs/PLAYER-UX.md` §10 (`fceca49…`) forbids any playability claim until its seven E2E scenarios pass and requires claims to be scoped to the exact matrix exercised. Both reports self-limit accordingly; this audit holds them to their own stated scope and promotes nothing.

## 2. Baseline reconciliation (all cited commits are on `main`)

Verified with `git merge-base --is-ancestor <sha> main`:

| Role | Full SHA | Reachable on `main` |
|---|---|---|
| Real-game evidence | `250897e881066f106d3d5abfc5e3c3f43617c5f5` | yes |
| Signed-URL redaction | `f98cded55177dda88f3aa5719493344c28e17ae2` | yes |
| Real-game merge | `1afd5dad11827fdb60ba981ee92c57b081f5c6b5` | yes |
| Config B narrow PASS evidence | `6fc397a574d40ed51e9a45402c5b217341ad243c` | yes |
| Config B merge | `bc084daa2a3ee9fc4696167eeab78bd07151b3a8` | yes |
| Kiri `DOCKER_BUILDKIT=0` builder diagnostic | `9ff46e5711d7fdc633d931c84e2ed0237b83636c` | yes |
| Current closeout record | `536879a08b8150d77bed6e16ddfe53f9960bbc41` | yes (HEAD) |

Both reports are therefore part of `main`, not branch-only material. The earlier H3/inventory finding "no committed frame blobs anywhere in git" (`docs/internal/E2E-CONSOLIDATED.md` at `fd24a24…`, `docs/internal/E2E-EVIDENCE-INDEX.md` at `c78e206…`) was true at those revisions but is **stale as of this baseline**: raw canvas PNGs, element PNGs, hashes, and gate artifacts are now committed.

## 3. PROVEN — re-verified facts

| ID | Fact | Verification performed here | Result |
|---|---|---|---|
| P1 | The real mike42 *8bit-table-tennis v1.0* ROM is committed on `main` at `examples/nes/evidence-real/table_tennis_v1.0.nes` | `git show main:<path> \| shasum -a 256` and `git cat-file -s` | **40,976 B**, SHA-256 `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` — exact match to the declared pin in `examples/nes/gamecomposer.yml`, the config-B manifest, and `rom-identity.json`. |
| P2 | Fetch identity of that ROM is recorded, with secrets removed | Read `examples/nes/evidence-real/rom-identity.json`; commit `f98cded` redacted the SAS/token query string; grep of text artifacts in `examples/nes/evidence-configb`, `tests/e2e-nes-configb`, `examples/nes/evidence-real`, `tests/e2e-nes-real` for `sig=`, `skoid=`, `jwt=`, `X-Amz-Signature`, `token=` found **no matches** | HTTP 200, exit 0, independent `hashlib.sha256` match, size match, iNES magic `4e45531a`, `outcome: VERIFIED_REAL_GAME`; no signed URL/token in committed text. |
| P3 | Config B manifest is a genuine local-source (`path`) manifest; no URL source in either block | Read `examples/nes/evidence-configb/config-b.manifest.yml`; re-hashed manifest, JSNES and ROM blobs from `main` | Manifest SHA `35c4e789640516e75caea579eb3b0676bb390af422b29f1cd2ce1df432a52263`; emulator `../image/jsnes.min.js` → committed blob `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e`, 125,207 B; game `../evidence-real/table_tennis_v1.0.nes` → `0512245…`, 40,976 B; no `url` key. |
| P4 | The config-B gate artifact is internally hash-linked and self-consistent | `git show main:tests/e2e-nes-configb/artifacts/gate-assessment.json`; compared its `analysisSha256` with the actual blob hash | `verdict: PASS`, `failedGates: []`, all G1–G7 `passed: true`; recorded `analysisSha256` `f23494b700e5bf579aa654a1ce40edf930f3a4a8cdc4e4245ed3433599cf8e1d` equals the main blob SHA of `tests/e2e-nes-configb/artifacts/analysis.json`. |
| P5 | Frame digests cited in the reports are the digests of the committed PNGs | Re-hashed selected raw canvas PNGs from `main` | Title `c8b9aac6…d50a` and ENTER transition `ed6a1a75…911c` are identical in both evidence sets and match the reports; config-B `x-down-1530` `218a6b37…96d5` and `arrowdown-held-3060` / final `a2c12ad6…7134` match; real-game `x-down-1530` `1833c949…bb1d` and `arrowdown-held-3230` / final `a2c12ad6…7134` match. |
| P6 | Served bytes and session telemetry agree with committed blobs | Read `http-verification.json`, `manifest-validation.json`, `gate-assessment.json`, and `sessions.json` from `main`; checked `sourceSessionsSha256` | All four GETs (`/`, `/rom`, `/jsnes.js`, `/license`) recorded 200 with body SHA equal to committed blob; `/rom` and `/jsnes.js` also equal to manifest pins. Real-game `analysis.json` `sourceSessionsSha256` `132bd5fa…af67` equals the main blob SHA of its `sessions.json`; config-B `manifest-validation.json` reports `passed: true`, `networkUsed` false, `romRehash.matchesKnownRealGame: true`. Both reports record zero page/console errors, zero HTTP ≥400, zero failed requests, zero crashes across two fresh sessions. |
| P7 | Both reports explicitly disclaim Kiri product-path playability and all broader claims | Read §9 of `CONFIG-B-PLAYABILITY.md` and §7 of `REAL-GAME-PLAYABILITY.md`, plus `docs/internal/REPORT-INTEGRATION.md` on `main` | Each labels itself a **narrow host-local PASS only**, "NOT a Kiri `gamecompose up` product-path PASS"; no Linux/Windows/SteamOS, PS3, gamepad, audio or save claim. The closeout doc repeats the same boundary. |
| P8 | The Kiri product-path record on `main` does **not** establish a PASS | Read `tests/cli/evidence/VERDICT-buildkit0.20261128T052614Z.md` and `docs/internal/REPORT-INTEGRATION.md` from `main` | Builder diagnostic verdict **INCONCLUSIVE** (180.007 s timeout, SIGKILL, no image, no root cause); closeout records a bounded `gamecompose up` timeout (180.009 s, no new container) and no daemon restart. |

**Note on the older "broken artifact chain" finding (F19 / matrix §6):** at `c78e206…` the only committed NES ROM was the synthetic `green.nes` (`ee197750…4b33`, 24,592 B), which does not match the declared `0512245…` pin. That finding was correct then but is now resolved for the real-game path: the exact pinned bytes are committed as `table_tennis_v1.0.nes` (P1). `green.nes` remains a separate palette-probe fixture and was explicitly **not** used in either narrow PASS run.

## 4. UNPROVEN — no claim made here

| ID | Proposition | Status | Why / boundary |
|---|---|---|---|
| U1 | Kiri `gamecompose up` product-path playability for NES (or any platform) | **UNPROVEN — explicitly not claimed** | No successful container create/up is recorded; `POST /containers/create` is wedged (P8). The narrow PASS used a temp local `serve.py` + Playwright on localhost, never Kiri. |
| U2 | Config A (URL + SHA) product-path playability | **UNPROVEN** | The config-B run deliberately uses `source.path`; historical URL-source checks are source-acquisition evidence only, not a Kiri launch or gameplay result. |
| U3 | Full `tests/e2e-strategy/STRATEGY.md` "PASS — playable path evidenced" and all seven `docs/PLAYER-UX.md` §10.1 scenarios | **UNPROVEN as a product-path/overall claim** | The reports have two fresh sessions, input timestamps, before/after frames and a static-title baseline, but they exercise a host-local server, not the generated-artifact → Kiri runtime path; no filled `REPORT_TEMPLATE`, no Kiri core identity, no error-taxonomy/gamepad/audio/save/reconnect/blur coverage. |
| U4 | Other hosts (Linux, Windows, SteamOS) and PS3 | **UNPROVEN** | Both runs were macOS localhost; PS3 remains blocked (no core/game/manifest). |
| U5 | Gamepad input, audible audio, save/checkpoint, reconnect, focus-loss behaviour, latency, console/headless parity | **UNPROVEN** | Out of both reports' scope; their own verdict sections say so. |
| U6 | The exact historical live runs are replayable by this audit | **UNPROVEN (not attempted)** | This audit is documentary/hash verification; it neither re-ran Playwright nor issued any Kiri command. The committed artifacts are consistent, but live reproduction requires the original harness and environment. |
| U7 | Any SNES playability PASS | **UNPROVEN** | Out of scope; the SNES real-game evidence is separately labelled INCONCLUSIVE in `docs/internal/REPORT-INTEGRATION.md`. |

## 5. Reproduce this audit (read-only; no Kiri action)

```sh
cd <repo-root>
git rev-parse main                                   # 536879a08b8150d77bed6e16ddfe53f9960bbc41
for c in 250897e881066f106d3d5abfc5e3c3f43617c5f5 \
         f98cded55177dda88f3aa5719493344c28e17ae2 \
         1afd5dad11827fdb60ba981ee92c57b081f5c6b5 \
         6fc397a574d40ed51e9a45402c5b217341ad243c \
         bc084daa2a3ee9fc4696167eeab78bd07151b3a8; do
  git merge-base --is-ancestor "$c" main && echo "$c on main"
done
git show main:examples/nes/evidence-real/table_tennis_v1.0.nes | shasum -a 256   # 0512245…
git cat-file -s main:examples/nes/evidence-real/table_tennis_v1.0.nes            # 40976
git show main:examples/nes/evidence-configb/config-b.manifest.yml | shasum -a 256
git show main:tests/e2e-nes-configb/artifacts/analysis.json | shasum -a 256      # f23494b7… (== gate-assessment.analysisSha256)
git show main:examples/nes/evidence-configb/session-1/raw-canvas/03-enter-down-510.png | shasum -a 256  # ed6a1a75…
git show main:tests/cli/evidence/VERDICT-buildkit0.20261128T052614Z.md | head -8  # INCONCLUSIVE
```

## 6. Bottom line

The real mike42 game with SHA `05122457672f…` is committed on `main` and its bytes match the declared pin. The config-B and real-game reports present a coherent, hash-linked **host-local narrow PASS** for the shipped player + committed JSNES + that real game in two fresh browser sessions with held keyboard input and recognisable frame changes; that narrow claim is PROVEN at its stated scope by the committed artifacts. Nothing in this audit establishes Kiri product-path playability, cross-host support, gamepad/audio/save behaviour, or the full E2E/§10 gate — all of those remain UNPROVEN and are not claimed. No Kiri restart, no Kiri command, no push and no merge were performed by this audit.
