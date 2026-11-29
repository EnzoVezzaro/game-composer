# Report integration — SNES R1 evidence and current `main`

This document reconciles the SNES R1 browser evidence with the repository's current `main`. It does **not** add a new test result; it states which earlier report claims are now stale, which are present in `main`, and what remains unverified.

## Baselines

| Item | Revision | Note |
|---|---|---|
| Baseline named by the task | `c99b4ded6a576f52e54f7d8ee850892add1bfb13` (`c99b4de`) | "require player readiness across lifecycle paths" |
| Tested worktree HEAD | `4c9ccff97baf06b46ca88348e397d978f8df390e` | ancestor of `c99b4de`; contains the SNES player fixes and the superseded `examples/snes/EVIDENCE.md` |
| `main` / `origin/main` observed at closeout | `642f7729643f3aac09ba0e8764cb0f55816f0d18` | advanced by other agents during this run (`fde7d40`, `baddf2b`, `64aaa5b`, `97bcddf`, `642f772`) |
| Branch used | `EnzoVezzaro/gc-snes-hy4-e2e` | not fast-forwarded; no push, merge or deploy |

The older `examples/snes/EVIDENCE.md` recorded revision `321e188…` and described the `serve.py` `do_HEAD` change and the `player.html` `EJS_startOnLoaded=false` change as uncommitted / not on `main`. **Those statements are stale.** Both fixes landed in `4c9ccff`, which is an ancestor of the requested baseline `c99b4de` and of the current `main` `642f772`. The rewritten evidence file is issued against the `c99b4de` baseline and states the worktree HEAD explicitly.

## Present-in-`main` verdict

| Change / claim | Present in `main`? | Basis |
|---|---|---|
| `examples/snes/image/serve.py` `do_HEAD` (ROM HEAD probe returns 200 with correct `Content-Length`) | **Yes** | committed in `4c9ccff`; ancestor of `c99b4de` and `642f772`; `HEAD /rom` 200 + `Content-Length: 262144` observed in this run using the shipped file |
| `examples/snes/image/player.html` `EJS_startOnLoaded=false` and inline empty favicon | **Yes** | committed in `4c9ccff`; ancestor of both baselines; Start Game gesture observed with zero console errors / zero HTTP ≥400 |
| Player-readiness lifecycle change | **Yes** | commit `c99b4de`, on current `main` |
| Kiri absent-container inspect fixes (`fde7d40`, `baddf2b`) | **Yes in `main`**, but **not in the tested worktree** | both are descendants of `c99b4de`; this worktree stayed at `4c9ccff`, so the fixes were neither exercised nor credited here |
| Previous "PASS — scoped" playability label in `EVIDENCE.md` | **Superseded** | this run produced a 2-colour canvas after BUTTON_1 and a byte-identical frame after DPAD_RIGHT; label is now INCONCLUSIVE |

## What the current evidence establishes

- Pinned assets match their declared SHA-256 (`69e0903…` loader, 7594 B; `f1e3c673…` ROM, 262144 B).
- Host-local run of the **shipped** `serve.py` and `player.html` served those assets with correct `GET`/`HEAD` behaviour and a 404 for unknown paths.
- In two fresh headed-Chrome sessions, a real Start Game click produced `started=true`, `paused=false`, a recognisable rendered garden scene, and an advancing frame counter; zero console errors, zero HTTP ≥400, zero failed requests.
- Keyboard DPAD_RIGHT (`ArrowRight`, index 7) and BUTTON_1 (`z`, index 8) reached both `gameManager.simulateInput` and the `cwrap("simulate_input")` core boundary, with the live key map recorded.

**This is fallback evidence on a host-local server, not a Kiri/PaaS launch result and not a playability PASS.** Full details, exact commands, digests and timestamps are in `examples/snes/EVIDENCE.md` and `examples/snes/evidence/run-2026-11-28/`.

## Still unverified / INCONCLUSIVE

1. **Real Kiri lifecycle.** `gamecompose --no-open up` timed out twice at 240 s (`inspect --format`, then `run --detach`). `ps` reported `snes: absent`; `logs` exited 1 with `No such container: gc-bac27303af6d-snes`. The Kiri engine's `POST /containers/create` hung for every probed image/name while read endpoints responded; a daemon sample showed all `kiri-api` threads blocked on a VmLink mutex. Coordinator decision forbade a daemon restart and further retries. No SNES container was ever created.
2. **In-game response to input.** After DPAD_RIGHT the canvas PNG was byte-identical to the before-frame (SHA `03f2007b…`), so no visual movement was demonstrated. After BUTTON_1 the canvas became a permanent 2-colour blank (SHA `00de8237…`) in both sessions while the frame counter kept advancing and `paused` stayed `false`. No recognisable frame was ever recovered, including after START/A/B/SELECT probes and long waits.
3. **Later `main` fixes.** The absent-container inspect fixes on current `main` were not present in the tested worktree and were not re-tested after this run.
4. **Un-exercised player surfaces.** Gamepad passthrough, audible audio, save/load, reconnect/blur behaviour, latency, console/headless parity and the full `docs/PLAYER-UX.md` §10 error taxonomy.
5. **Platform gaps.** Only the browser-local Linux-container target in `examples/snes/gamecomposer.yml` was considered. Windows, macOS, SteamOS and PS3 remain unsupported/unverified; no claim is made for them.
6. **No production action.** No push, merge, deploy, spend, change to 8788, or change to any other agent's container was performed.

## Repository integration after the evidence snapshot

The preceding “no merge” statement describes the evidence-capture window, before the worker closed its task. The worker then committed the report and run artifacts as `beaddd573ae952bcd65865285c723f33877ea0d2`. That commit was merged into `main` and pushed as `e0a4ef158327b1a5014e639a12e8116e18bfd3e9`; `origin/main` was verified at the same SHA. No deployment or Kiri restart was performed.

## Current closeout verification — 2026-11-28 (`7adbc6e`)

This follow-up records the current repository and runtime checks. It supersedes the earlier `642f772` “current main” reference above for repository state, while preserving that section as the historical SNES R1 integration snapshot.

### Product-path and platform verdicts

- `main` and `origin/main` were both `7adbc6ed40f664e31179e05bcfb79ab3d35f9ff2` at verification. Three local worker refs had no net unmerged file content: the desktop lifecycle evidence and PS3 guest adjudication match files already in `main`; the evidence matrix in `main` is a newer historical-snapshot revision than its old worker ref.
- The Config B NES real-game report is a **narrow host-local PASS** only: it exercises the shipped player with a real pinned NES game on a localhost browser. It is explicitly **not** a Kiri product-path PASS.
- The latest SNES real-game input-sequence report is **INCONCLUSIVE**: two fresh browser sessions produced a recognisable initial frame, then a blank two-colour canvas after input. It is host-local fallback evidence, not a Kiri run.
- A bounded real `gamecompose up` attempt using an isolated copy of the URL-based NES example timed out after 180.009 seconds, with no CLI output and no new container in `kiri ps`. The existing test containers remained present. This attempt does not localize the daemon fault or prove a successful Kiri lifecycle.
- The controlled Kiri builder diagnostic is **INCONCLUSIVE**; it did not identify a root cause. No daemon restart or further container-create retry was performed.
- PS3 remains **BLOCKED**: no PS3 emulator/adapter or required supplied system/game assets are available. The current runtime admits Linux guests only; Windows, macOS, and SteamOS manifest labels do not establish runnable guests. Host compatibility and guest OS support are separate.

### Local verification results

| Surface | Result | Boundary |
|---|---|---|
| Python | `19 passed, 6 subtests passed` when excluding `tests/url-source/test_url_source.py` | A full pytest collection attempt imports that script-style URL-source self-check, which calls `sys.exit()` at module import. Its own self-check reported `12/12` checks passed; pytest collection did not complete. |
| SDK | Build, typecheck, and `7/7` tests passed | Contract tests; not a live Kiri run. |
| Desktop | Syntax check and `5/5` tests passed with the project Python dependencies configured | Bridge/API tests; not a live desktop UI or playable Kiri session. |
| Web player | NES host-local input-correlated evidence is documented; SNES is INCONCLUSIVE | Neither result completes the Kiri `up` path. |

**Closeout:** documentation and local SDK/desktop/Python checks are on synchronized `main`, but the requested full end-to-end run is not complete. The external Kiri container-create hang is the current execution gate; no PS3 or non-Linux guest PASS exists. No deployment or Kiri daemon restart was performed.
