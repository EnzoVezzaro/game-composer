# SWARM H9 — gaps to a real Kiri create/start product-path proof

**Run type:** evidence re-read only. **Owner:** this file, inside the new `tests/cli-swarm/` directory.

**Boundaries (held):** only `tests/cli-swarm/` was authored; no file under `tests/cli/`,
`gamecomposer/`, `examples/`, `docs/`, or `tests/desktop/` was modified. **No Kiri create
retry** (`kiri run`, `kiri start`, `POST /containers/create`), no container action, no
Kiri/daemon restart, no push, no merge. No new run was executed; nothing below upgrades
an existing artifact into a stronger claim. No playability claim is made.

## What "product-path proof" means here

A current, raw-captured chain: **shipped manifest → real CLI/SDK/desktop invocation →
fresh Kiri container create (`kiri run --detach` / `POST /containers/create`) and, where
applicable, restart (`kiri start`) → published player URL with readiness gate → rendered
frame and correlated real input in two fresh sessions.** A static config check, an HTTP
200, a mocked lifecycle test, a host-local server run, or a historical container start
does not satisfy this chain.

## Evidence re-read on `main` (read-only)

`main` observed at `536879a08b8150d77bed6e16ddfe53f9960bbc41`. Blob hashes are SHA-256 of
`git show main:<path>` (they match the on-disk copies in this worktree, so the re-read is
against `main`, not a divergent local variant).

| Source (path on `main`) | Last-touch commit | Blob SHA-256 | What it establishes | Boundary that matters here |
| --- | --- | --- | --- | --- |
| `tests/cli/README.md` | `f833ee7524e02e2e6651f73114e9528b68321e95` | `148f26fa095704c411c82e1edd3fda860d2f59cf790c8ea89b259bf7dbfbbaf2` | Real CLI `config`/`up`/`status`/`down` against Kiri; HTTP 200 with byte-exact local assets | Self-labelled lifecycle/transport only: no input, frames, saves, or product path |
| `tests/cli/evidence/SUMMARY.20261128T035131Z.md` | same | `dd6acef01a396424f6a49891c48ca9571c56cbce935be7588fca0a1323cdd4fc` | Reference-run inventory and its stated boundary | Historical, local-source, `--no-open` |
| `tests/cli/evidence/up.20261128T035131Z.txt` | same | `d9d394889d443d5d6964dcc49822db86288abb2c4e5b049deb1a58444fa0dd00` | `up` exit 0 at 03:51:32Z, `nes: started http://127.0.0.1:54288/` | One output line; no create argv/timing captured |
| `tests/cli/evidence/kiri-inspect.20261128T035131Z.txt` | same | `4ae0ab66c44295d49437cf23fe27d5ca5d467bcf14af72f7cc693b446629609e` | `Created 2026-11-28T03:51:33.129941000Z`, `StartedAt …03:51:33.136480000Z`, `Running: true`, port `127.0.0.1:54288 -> 8080/tcp`, read-only binds | **Genuine fresh create+start**, but *historical* and via a test-owned manifest |
| `tests/cli/evidence/kiri-ps.20261128T035131Z.txt` | same | `9afa5dc4759f384dea5a7241c3b7c9d5db1f732bcb93c87cc86ddfb375503946` | `kiri ps` shows the container "Less than a second ago" among other worktrees' containers | Corroborates freshness at 03:51Z only |
| `tests/cli/evidence/VERDICT-buildkit0.20261128T052614Z.md` | `fce43890e4181eedc8b7d93c496395cb10d92ee9` | `f31fdd288d7f6e213bfe927762be458800b2d7cbcda0357f5f39ccf3c36e5473` | `DOCKER_BUILDKIT=0` build hung 180.007 s, killed `-9`, no image, no root cause | Verdict **INCONCLUSIVE**; clears neither the build nor create path |
| `tests/desktop/LIVE_KIRI_EVIDENCE.md` | on `main` | `d5f2ff22e2dec785ac612d4c6eb9d65a04122a71d9c9dfc0f35eebf1dd5e5b0f` | SDK/desktop bridge `up`/`status`/HTTP/`down` at 04:14Z with published URL | No frame: browser host unavailable, native clicks `noWindowsAvailable`, Chrome bind `timeoutReached` |
| `examples/nes/REAL-GAME-PLAYABILITY.md` | `250897e881066f106d3d5abfc5e3c3f43617c5f5` | `e2ce03c7df9e063e043cfdb8b1217682279284f7b8769dda49b42ea2a91b3689` | Narrow **host-local** PASS: shipped player + vendored JSNES + real pinned mike42 ROM, input-correlated frames in two browser sessions | Explicitly **NOT** a Kiri `gamecompose up` product-path PASS: "Kiri POST /containers/create is wedged" (line 219) |
| `docs/internal/REPORT-INTEGRATION.md` | `536879a08b8150d77bed6e16ddfe53f9960bbc41` | `88d8de9539a6c90225643cce64d12873719df78afc2805d8c72d67f4d54339d1` | Current closeout: bounded `gamecompose up` timed out at 180.009 s with no CLI output and no new container; "the external Kiri container-create hang is the current execution gate"; no daemon restart or create retry performed | The gate is still open on `main`; the 03:51Z create success is stale relative to it |

For the specific 03:51Z lifecycle artifacts, the last-touch commit is `f833ee7` even
though `main` HEAD is later: the later `tests/cli/` commits added only the separate
05:26Z build-diagnostic verdict, and the closeout doc was added separately.

## Gaps to a real create/start product-path proof

Each gap is a *missing or stale evidence class*, not a claim that the product cannot work.
None was probed during this task.

| # | Gap | Evidence basis | What would close it |
| --- | --- | --- | --- |
| G1 | **No current-state fresh create/start.** The only executed fresh create is 03:51Z, before the create wedge recorded in the closeout. | `kiri-inspect.…035131Z.txt` (`Created`/`StartedAt`) vs `docs/internal/REPORT-INTEGRATION.md` (@`536879a`) | One new bounded CLI `up` on the current daemon with raw stdout/stderr, exit code, and `kiri ps`/`inspect` showing a freshly created container. **Not retried here.** |
| G2 | **The `kiri start` (existing stopped container) branch is unexercised.** `runtime._run_service` has a distinct `_run(base, "start", container)` path for a container that already exists but is not running; the CLI evidence covers only first-time `run --detach` and then `down`. | `gamecomposer/runtime.py` on `main`; `tests/cli/evidence/{up,down}.…035131Z.txt` | Capture `up` → `stop` → `up` for one service, with the `start` invocation, timestamped `State.Status` transitions, and readiness result. |
| G3 | **The create call itself is not captured.** `up` printed only `nes: started …`; no argv, exit, timing, or API request/response for `kiri run --detach` / `POST /containers/create` was recorded. Freshness is inferred from inspect, not from the create operation. | `up.…035131Z.txt` (single line, exit 0) | Raw capture of the exact create/start invocation and its result, correlated to `Created`/`StartedAt`, including the failure mode when the create wedges. |
| G4 | **Product manifest / product invocation not exercised.** The lifecycle run used an owned `tests/cli/gamecomposer.local.yml` with local `path` sources and `--no-open`; the shipped `examples/nes/gamecomposer.yml` (config A, URL+SHA, real pinned ROM) was never created/started in Kiri, and the default browser-open path was skipped. | `config.…035131Z.txt` (`source.path`, `--no-open` in `up` CMD); `examples/nes/REAL-GAME-PLAYABILITY.md` line 219 | Run the shipped manifest through the real product surface, recording source acquisition, the real pinned cartridge, the opened player URL, and the create/start calls. |
| G5 | **No frame or input evidence tied to a Kiri-created container.** The host-local real-game PASS used a separate localhost server; the desktop Kiri run published a URL but obtained no frame. | `examples/nes/REAL-GAME-PLAYABILITY.md` §2 and verdict scope; `tests/desktop/LIVE_KIRI_EVIDENCE.md` lines 24–30 | Capture timestamped before/after frames and correlated input from the player URL that the Kiri container published, in the same session as the create/start proof, and repeat in a second fresh session. |
| G6 | **Fresh image build not proven.** `run.sh` captures no `kiri build`; `_build_if_needed` builds only when `image inspect` misses, so the evidence does not show whether the image was built in that run or reused. The only isolated build probe hung and was INCONCLUSIVE. | `tests/cli/run.sh` on `main` (no build capture), `kiri-inspect.…035131Z.txt` (`Image: gamecomposer-19bdbea938a0-nes:local`); `VERDICT-buildkit0.…052614Z.md` | A bounded, successful build of the shipped Dockerfile from a clean tag with raw log and resulting image ID, or a documented trusted prebuilt image with its digest. |
| G7 | **Readiness gate not evidenced for the current code.** A later fix (`c99b4de`) requires player readiness across lifecycle paths, but the 03:51Z `started` result predates it; the historical `_run_service` defect (returns `started` without health) was recorded against the older source. | `docs/internal/REPORT-INTEGRATION.md` present-in-main table; `docs/internal/E2E-EVIDENCE-INDEX.md` F20 | In the new create/start capture, show the running container, published URL, and successful readiness wait (or the exact failure log) under the current code, not just the `started` string. |
| G8 | **No two-session fresh repeat on the product path.** One container was created and removed in the CLI run; the two-session repeat exists only on the host-local server. | `kiri-ps-after.…035131Z.txt` (empty) and `tests/cli/README.md` boundary; `REAL-GAME-PLAYABILITY.md` | Two independent create→start→input→frames→down cycles through the product path with distinct hashed artifacts. |
| G9 | **Hard execution gate: create wedge not localized.** Read endpoints answered while `POST /containers/create` hung; a daemon sample showed `kiri-api` threads blocked on a VmLink mutex; the builder diagnostic did not localize a root cause. No restart, create retry, or further probe was authorized. | `docs/internal/REPORT-INTEGRATION.md` §§ "Still unverified" and "Current closeout"; `VERDICT-buildkit0.…052614Z.md` §§ "Why … INCONCLUSIVE" / "What would be required" | Separately authorized bounded daemon/builder inspection or an operator unblock. **Out of scope for this task; deliberately not attempted.** |

## Bottom line

`main` contains genuine but **historical and narrowly scoped** CLI lifecycle evidence: a
fresh Kiri create+start happened at 03:51Z and a desktop-bridge lifecycle ran at 04:14Z.
Neither is a current Kiri create/start **product-path** proof, because the create wedge is
recorded as still open at `536879a`, the run used a test-owned manifest with `--no-open`,
and no frame/input evidence is tied to a Kiri-created container. G1–G8 are evidence gaps;
G9 is the blocking runtime gate. No create retry, Kiri restart, push, or merge was
performed, and no playability claim is made.

## Read-only reproduction

```sh
git rev-parse main                                      # 536879a08b8150d77bed6e16ddfe53f9960bbc41
git show main:tests/cli/evidence/SUMMARY.20261128T035131Z.md | shasum -a 256
git show main:tests/cli/evidence/kiri-inspect.20261128T035131Z.txt \
  | grep -o '"Created":"[^"]*"\|"StartedAt":"[^"]*"\|"Running":true'
git show main:examples/nes/REAL-GAME-PLAYABILITY.md | grep -n 'POST /containers/create'
git show main:docs/internal/REPORT-INTEGRATION.md | grep -n -i 'execution gate\|180.009'
git show main:tests/cli/evidence/kiri-ps-after.20261128T035131Z.txt
```
