# SNES host-local evidence audit — SWARM H4

**Audit verdict: the launch+input+display proof is INCOMPLETE. The single missing link is the display leg — a recognisable in-game *after*-frame correlated with a recorded real input, in both fresh sessions.**

**This document makes no playability claim, in either direction.** It audits committed evidence only. It is not a run, not a re-test, and not a product-path verification.

## 1. Ownership and non-actions

- Only `tests/snes-swarm/` (new) is authored. No product source, spec, config, example, existing test, or existing document was created or edited.
- **No Kiri action:** no container, daemon, restart, deploy, `gamecompose up`, or `8788` action was performed or attempted. The product-path launch gap described in §5 is therefore left open by design, not closed here.
- No browser session, ROM fetch, network post, push, merge, or release was performed.
- No conclusion is drawn about whether the game is or is not playable. "INCONCLUSIVE" is a statement about the evidence on main, not about the game.

## 2. Base revision and provenance

| Item | Value |
|---|---|
| Audited baseline | `main` = `536879a08b8150d77bed6e16ddfe53f9960bbc41` (`origin/main`) |
| Host-local SNES evidence commit | `a761db24be7fd4497d8d1a1944b95ad74ae22810` — "Add narrow macOS host-local SNES playability evidence (INCONCLUSIVE)" |
| Integration merge into main | `7adbc6ed40f664e31179e05bcfb79ab3d35f9ff2` — "merge: integrate SNES real-game input-sequence evidence (a761db2, honest INCONCLUSIVE)" |
| Earlier host-local fallback commit | `beaddd5` — "test(snes): record R1 fallback evidence and honest INCONCLUSIVE verdict" (merged via `e0a4ef1`) |

## 3. Evidence inventory on main (audited, not re-run)

| Artifact (path at `main`) | SHA-256 of blob | What it contains |
|---|---|---|
| `examples/snes/REAL-GAME-PLAYABILITY.md` | `98749fad1890e770b2fb92f64bf135b509b2b5f2ae958065dae0019a6edc88f0` | Newest run `2026-11-28T0749Z`; self-verdict **INCONCLUSIVE**; exact failing gate named |
| `examples/snes/evidence-real/run-20261128T0749Z/summary.json` | `b5981322d4e33d7ed3d8307a2a606e5fae0886c36c70d2424ef7e2960621d526` | Machine-readable criterion, per-frame metrics, `verdict: INCONCLUSIVE` |
| `examples/snes/EVIDENCE.md` | `8b0fbbf84305559ac4564a00ec2a533d7099b69287755fe6c1d62ea6193f7523` | Earlier R1 host-local fallback run; self-verdict **INCONCLUSIVE** |
| `tests/e2e-snes-real/` (`run.sh`, `run.js`, `analyze.py`, `diagnose.js`, `diagnose-variants.js`, `fetch-assets.py`, `artifacts/`) | tree under `a761db2` | Reproducible fetch/serve/drive/analyze harness and raw diagnostic sweep logs |
| `docs/internal/E2E-EVIDENCE-INDEX.md` | `29ecc515a2e740e43ea89c6abf727816f07b58553b3b85dcf1e25d0be9c35e60` | Finding ledger; every playability proposition `UNPROVEN` (F01–F22) |
| `tests/e2e-strategy/STRATEGY.md` | (pass-bar source, E04 in the index) | Required bar: launch → real input → before/after display → fresh-session repeat |

Both SNES evidence documents on main label themselves **INCONCLUSIVE for playability** and explicitly decline a PASS. This audit agrees with that disposition and does not upgrade it.

## 4. Proof-chain audit (launch → input → display → repeat)

The bar in `tests/e2e-strategy/STRATEGY.md` requires four legs. Audited status of each leg on main, at **host-local scope only**:

| Leg | Present on main? | Audited basis | Boundary / gap |
|---|---|---|---|
| **Launch** | Partially — host-local only | Real Playwright click on `START GAME`; `started=true`, `paused=false`, `failedToStart=false`, `ejsVersion=4.2.3`, `gameUrl=/rom`; frame counter advances (280→1001, 301→1022). Pinned loader `69e0903b…` and genuine ROM `f1e3c673…` (262,144 B) fetched and digest-matched. | Only the unmodified shipped server/page on `127.0.0.1`, port changed. **No Kiri `gamecompose up` container was ever created** (R1 EVIDENCE.md). No product-path launch proof. Not attempted here (no Kiri action). |
| **Input** | Yes — at the core boundary | 16 logged calls/session to `gameManager.simulateInput` and `cwrap(simulate_input)`; live key map read from `defaultControllers[0]`; upstream-correct START (`Enter`) / A (`z`) identified from pinned source; exhaustive diagnostic sweep of all other keys. | Delivery to `simulate_input` is proven; *in-game response* to that input is not (see display leg). |
| **Display** | **No — this is the missing proof** | Pre-input frame `00-after-start-click` is recognisable: SHA `03f2007b91a48c0b7ae9a4b74efd253d7017e5455586d07adb9c9b99a9910d68`, 14 exact colours. Every post-input frame in both sessions is the **same 2-colour blank**: SHA `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748`, 2 colours (`#000000` + `#10131a`). | `summary.json` gate field `recognisableChangedAfterFrames: []` in **both** sessions. No recognisable after-frame correlated with a real input exists. |
| **Repeat (fresh session)** | Mechanically present, substantively fails | Two fresh headed-Chrome sessions ran; both produced identical verdicts. | Repeatability of a *failing* display leg is not a pass; it only confirms the same missing proof twice. |

### The exact missing proof

`summary.json` defines the criterion as: `recognisableMinExactDistinctColors = 8`; `change = after SHA-256 != pre-input SHA-256`; `correlation = real keyboard press recorded immediately before the after-frame in the same session`; `bothSessionsRequired = true`.

The gate computes `recognisableChangedAfterFrames` = frames that are (a) recognisable (≥8 exact colours) and (b) SHA-changed vs the pre-input frame. **That list is empty in both sessions.** Launch and input are individually established, but there is no display observation that can be chained to them. Concretely, the missing artifact is:

> In each of two fresh sessions, a canvas frame captured immediately after a timestamped, upstream-correct real input (START/A), with **≥8 exact distinct colours** and a **SHA-256 different from** `03f2007b…`, while the same session records delivery of that input to the core boundary.

Until such a frame pair exists, the launch+input+display chain is broken at display and no playability PASS bar is met. The blank is on the emulator framebuffer (two independent capture paths agree), not a cleared back-buffer artifact; the frame counter keeps advancing, so the loop is not halted.

### Independent verification performed for this audit

Without re-running any emulator or touching Kiri, the two committed PNGs were decoded from `main` blobs and measured directly:

| Frame | Bytes | SHA-256 | Dimensions | Exact colours | Palette |
|---|---:|---|---|---:|---|
| `session-1/00-after-start-click.png` | 37,610 | `03f2007b…9910d68` | 2176×1634 | **14** | includes `25,166,107`, `49,105,181`, `66,142,90` … |
| `session-1/01-after-start.png` | 14,164 | `00de8237…0395748` | 2176×1634 | **2** | `(0,0,0)`, `(16,19,26)` only |

This independently confirms the report's central measurement: a recognisable pre-input scene and a 2-colour blank after the first input, with SHA-256s matching `summary.json`.

## 5. Boundaries that must not be over-read

- **Not a product-path proof.** No Kiri container, `gamecompose up`/`ps`/`logs` lifecycle, or config-B host-local path is verified by this audit. The R1 EVIDENCE.md records those as INCONCLUSIVE due to infrastructure; this task forbids Kiri action, so they remain so.
- **Not a substitute-ROM concern.** The ROM under test is the genuine upstream built `pocket-bugs.sfc` (SHA `f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad`), not a synthetic or placeholder substitute. The gap is the display response, not artifact identity.
- **Causal explanation is explicitly unproven.** The upstream source-level inference in `REAL-GAME-PLAYABILITY.md` (VRAM DMA in `snesstudio_set_scene()` without an explicit VBlank wait) is labelled "inference, not a finding." Do not upgrade it to a defect verdict or to a playability conclusion.
- **Out of scope everywhere:** gamepad passthrough, audio, save/load, reconnect/blur, latency, console/headless parity, and any host other than the macOS host-local fallback (Linux/Windows/SteamOS/PS3 remain unverified).
- The exhaustive input sweep (all other keys byte-identical; long holds, immediate/delayed A, START+DPAD combinations) is a diagnostic, not a scored session, and does not supply the missing display proof.

## 6. Reproduction (read-only audit commands)

```sh
# Baseline and evidence commits
git rev-parse main
git rev-parse a761db2 7adbc6e

# Verify audited blob hashes
for f in examples/snes/REAL-GAME-PLAYABILITY.md \
         examples/snes/evidence-real/run-20261128T0749Z/summary.json \
         examples/snes/EVIDENCE.md \
         docs/internal/E2E-EVIDENCE-INDEX.md; do
  printf '%s  ' "$f"; git show main:"$f" | shasum -a 256
done

# Confirm the exact failing gate
git show main:examples/snes/evidence-real/run-20261128T0749Z/summary.json \
  | grep -n 'recognisableChangedAfterFrames\|verdict'

# Re-measure the two frames (PIL required)
# before = 14 colours / 03f2007b… ; after = 2 colours / 00de8237…
```

## 7. Bottom line

On main, the SNES host-local evidence establishes a real launch gesture and real input delivery at the core boundary, but **does not establish a recognisable in-game display response to that input** in either fresh session (`recognisableChangedAfterFrames: []` twice). That display leg is the missing launch+input+display proof for the real Pocket Bugs game, and it is why the committed verdict is INCONCLUSIVE. This audit records that gap without claiming playability, without any Kiri action, and without push or merge.
