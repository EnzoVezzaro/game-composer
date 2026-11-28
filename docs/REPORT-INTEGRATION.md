# Integration report — SNES evidence vs NES input-correlation harness

**Ownership:** this file only. Read-only reconciliation; no source edits, no push, no merge, no deploy.
**Baseline:** current `main` = `321e188727d82dca419181c143d700a8f66febc3` (`feat: integrate Game Composer runtime and examples`).
**Claim scope:** "proof" below means the specific observation recorded in the cited artifact. It is never a playability verdict (see §4.5).

## 1. Inputs read

### 1.1 SNES evidence set (`gc-snes-hy4-e2e` worktree, branch `EnzoVezzaro/gc-snes-hy4-e2e` at `321e188`)

**Tracking correction:** the evidence is *not committed*. `git status` in that worktree reports `?? examples/snes/EVIDENCE.md`, `?? examples/snes/evidence/`, and modified (uncommitted) `examples/snes/README.md`, `examples/snes/image/player.html`, `examples/snes/image/serve.py`. `git log --all` contains no commit touching `examples/snes/evidence/*` or any PNG. The files were read from the worktree on disk.

`EVIDENCE.md` claims **PASS — scoped**: launch, pinned asset delivery, browser rendering and keyboard-input delivery on the recorded host/browser; it explicitly disclaims a full `docs/PLAYER-UX.md` §10 playability claim. Recorded run: 2026-11-27 22:32–23:00 EST, Kiri container `gc-bac27303af6d-snes` started via `gamecompose --no-open up` at `http://127.0.0.1:55083/`, manifest `examples/snes/gamecomposer.yml` unchanged, headed Chrome 158.0.8127.38 / Playwright 1.64.0, EmulatorJS 4.2.3 (`snes9x`) with Pocket Bugs homebrew ROM. It records pinned loader/ROM SHA-256 matches, `config`/`up`/`ps` success, HTTP 200s for page/loader/ROM, frame counter 210 → 314 in two seconds, zero console errors and zero HTTP ≥ 400.

Evidence files, with SHA-256 verified locally (all match the `EVIDENCE.md` index):

| File | SHA-256 | Inspection |
| --- | --- | --- |
| `evidence/01-start-button.png` | `7d6fc8047e7cb7a69d6da681a8f98c98cf83fff59550f5647e10de3cac27d2fb` | 1280×1015 page with the `START GAME` affordance. |
| `evidence/02-before-input.png` | `abd3d51fcc7eab35cd2848dbe3f3121ec84d38242e7050d74ca620511df0bf58` | 1088×817 canvas, 14 colours, recognisable garden scene. |
| `evidence/03-player-full.png` | `e5bb2ecae06f0bf43010b1c23a7c8d539476c47ffedc2a0c5e5e5b11eddedbb8` | 1280×1015 full player page and rendered game together. |
| `evidence/04-after-input.png` | `530341296068e25abafd93bb74a6eda8511012d696ef5d222a9b43faca3143bc` | 1088×817, **2 colours (black transition state), 4,407 B** — not a recognisable gameplay frame. |
| `evidence/input-boundary.txt` | `198e597c3a5f49e11d91d8a62a9a9f4b6087057c7045c6c6daf5ef1ae5af8cf3` | Ten `simulateInput` calls (press/release pairs for DPAD_RIGHT, BUTTON_1, START, DPAD_LEFT, BUTTON_2) and the live key → SNES-button map. |

The `input-boundary.txt` log is the strongest SNES signal: it is a core-boundary acknowledgement (`gameManager.simulateInput`, backed by `Module.cwrap("simulate_input", ...)`). `EVIDENCE.md` itself states that the canvas SHA change (garden scene → blank transition) is *not* the definitive input evidence because in-game transition timing varies; the call log is.

The passing run depended on two **uncommitted** fixes: `serve.py` gained `do_HEAD` (main has only `do_GET`, so EmulatorJS's ROM probe would return 501), and `player.html` changed `EJS_startOnLoaded` from `true` (main) to `false` plus a real-click hint (main's programmatic auto-start leaves the AudioContext suspended and the WebGL canvas black). These are absent from `321e188`.

### 1.2 NES harness (`f2daa2632d0a1cde35476f633136bd0b41360572`, direct child of `321e188`, branch `EnzoVezzaro/gc2-codex-e2e`)

The commit adds the executable harness `tests/e2e/run.mjs` and updates `tests/e2e-strategy/{STRATEGY.md,REPORT_TEMPLATE.md}`. **Harness code is committed; its output is not** — `tests/e2e/.gitignore` ignores `artifacts/`, where `report.json` and four PNGs live in the `gc2-codex-e2e` worktree.

`tests/e2e/artifacts/report.json` (SHA-256 `9b2dfe29411b3e5965dc3e1d16ffb4428c4e2bc59db07122429b0e7718dc5125`) records `status: "PASS — input-correlated emulator state change observed"` at 2026-11-28T03:51Z. It uses the checked-in `examples/nes/green.nes` (24,592 B, SHA-256 `ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33`, served bytes verified identical), real JSNES in headless Chromium 156.0.8078.4. Two fresh contexts: after `Play` and `#status` = `Playing`, a 700 ms idle window produced 1,680 and 2,520 sampled canvas-pixel changes; holding `x` (NES A) for 700 ms produced **0** post-input changes (ratio 0) in both, with `PASS: input halted autonomous palette animation` and before/after PNG checksums attached.

`STRATEGY.md` at `f2daa26` requires a nonzero idle baseline and post-input changes below 35 % of baseline so autonomous animation cannot be mistaken for a response, and calls this "a minimal probe … not a general pass for arbitrary generated games". Its stricter gate is **"PASS — playable path evidenced"**, which this report does not claim. The harness starts `examples/nes/image/serve.py` directly with port/bind overridden via environment variables; it does not run `gamecompose up` or a Kiri container. The cartridge is a synthetic palette-animation probe, not a generated game or a shipped title.

## 2. Reconciliation against `main` at `321e188`

| Dimension | SNES evidence set | NES harness report |
| --- | --- | --- |
| Product-runtime launch | **Yes:** manifest → `gamecompose --no-open up` → Kiri container → loopback URL → browser. | **No:** bare Python player server launched by the harness, Kiri/CLI not involved. |
| Real emulator loaded artifact | EmulatorJS 4.2.3 / `snes9x`, digest-pinned loader and ROM, frame counter advancing. | JSNES from checked-in `jsnes.min.js`, exact `green.nes` bytes served and status `Playing`. |
| Input delivery evidenced | Keyboard gestures acknowledged at the core boundary by a ten-call `simulate_input` log plus live key map. | Timed Playwright `x` keydown/keyup in two fresh contexts; arrival inferred from the state change, not from a core-level call log. |
| False-positive control | Frame SHA changed, but to a blank transition state; authors rely on the call log, not the frame. | Explicit idle baseline (1,680 / 2,520) vs post-input 0; rejects autonomous animation by construction. |
| Display captures | Four PNGs; before = rendered scene, after = near-black transition. | Four PNGs (before/after × 2 sessions); before/after differ in the canvas region only. |
| Nature of observed response | Transition toward a blank state; no documented in-game action. | Animation *halted*; no positive in-game action demonstrated. |
| Repeatability | One recorded session (earlier port/build iterations noted, no second fresh session). | Two fresh browser contexts, both pass. |
| Present in `main` | **No:** evidence and `EVIDENCE.md` untracked; the two enabling fixes uncommitted. | **No:** only harness code is on a child commit; `report.json` and PNGs are gitignored/untracked. |
| Claim label | "PASS — scoped"; not playability. | "PASS — input-correlated emulator state change"; not "PASS — playable path evidenced"; not playability. |

## 3. Verdict

- **Real launch + input + display proof — SNES.** It is the only set that traverses the actual product launch path (manifest → `gamecompose up` → Kiri container → HTTP → browser), attaches before/after display captures from that run, and records a direct core-boundary input acknowledgement. The proof is scoped to the recorded host, headed Chrome 158, EmulatorJS 4.2.3 and Pocket Bugs ROM, and depends on uncommitted fixes (§4.2).
- **Partial evidence — NES.** The harness has the better false-positive control, checksums and two fresh sessions, and shows a genuine input-correlated state change in a real emulator. But it starts a bare local server instead of the Game Composer runtime, uses a synthetic probe cartridge rather than a generated or shipped game, and the response is a halted palette animation rather than a documented in-game action. It proves the input-to-state channel, not the product launch path or a playable game.
- **Strict reading:** if "response" must be a positive, recognisable in-game action, neither set fully qualifies — the SNES after-frame is blank and the NES change is a halt. The SNES core-boundary log and the NES idle-baseline comparison are complementary evidence of *input delivery*, not interchangeable proof of gameplay.

## 4. Conflicts and limits

1. **"Committed" vs untracked.** The SNES evidence is described as committed, but none of it (including `EVIDENCE.md`) is in git; only the three modified source files and untracked files exist in that worktree. The NES PASS is likewise only a local, gitignored artifact; the commit contains the harness, not its result. Neither PASS is recorded in `main` `321e188`.
2. **Reproducibility from `main`.** The SNES run cannot be reproduced from `321e188` as committed: without `do_HEAD` the ROM probe gets 501, and without the `EJS_startOnLoaded = false` gesture the canvas stays black. The report's "same commit as main" statement is true of the branch pointer and manifest, but not of the source that actually ran.
3. **Opposite-looking metrics.** SNES cites a *changed* frame SHA; NES cites *zero* post-input pixel changes. These are not contradictory — they measure different observables (a scene transition vs a halted idle animation) on different games and browsers. A changed frame alone would fail the NES harness's baseline test, and a halted animation alone does not prove the specific game action intended by the player.
4. **Non-transferable launch/matrix.** Kiri-container launch with a CDN-loaded core in headed Chrome 158 vs a bare local server with a checked-in core in headless Chromium 156 cannot be merged into one "launch proven" claim for both consoles. No single run covers both.
5. **No playability claim beyond frames.** Per `docs/PLAYER-UX.md` §10.1–10.2, neither set exercises the full gate (gamepad connect/map/input, pause/resume/restart/exit, all §8.1 errors, disconnect/reconnect, blur/visibility), so both surfaces remain **contract-ready / unverified** outside the scoped observations above. This report makes no claim that either game is playable, and asserts nothing about audio, gamepad, saves, latency or general runtime behaviour.
