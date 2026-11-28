# PS3 and guest OS blockers vs. actual Kiri capability (swarm C4)

**Verdict.** On committed evidence, Kiri gives Game Composer exactly one capability that matters here: it builds and runs **Linux containers** through a Docker-compatible CLI, and on the one host exercised (macOS `darwin/arm64`, Kiri `0.2.2`) those containers run inside a `linux/arm64` VM. It does not boot Windows, macOS, SteamOS, or PS3 guests, and the adapter passes it no GPU, device, or controller access. Every PS3 and non-Linux guest blocker below therefore stands. **No adapter is implemented by this document, and no playability is claimed for any target, Linux included.**

Evidence base: commit `5312160` (`docs/PS3-GUEST-ADJUDICATION.md`, `docs/PS3-ADAPTER-FEASIBILITY.md`, `docs/PLATFORM-MATRIX.md`, `docs/OVERALL-REVIEW.md`, `gamecomposer/runtime.py`, `specs/game-compose.schema.json`). No Kiri command was run, restarted, or reconfigured for this adjudication.

## What Kiri actually does in this codebase

| Capability | Committed evidence | Status |
| --- | --- | --- |
| Run Linux containers via Docker-API CLI | `gamecomposer/runtime.py:1-4` (module contract); `runtime.py:301-325` (`kiri run --detach --init ... --cpus --memory --network --publish 127.0.0.1::port`); `docs/OVERALL-REVIEW.md` line 14: `up`/`status`/`logs` succeeded on local Kiri 0.2.2 | **Observed** (lifecycle smoke on one host) |
| Guest kernel/arch on the tested host | `docs/PLATFORM-MATRIX.md` local evidence: Server `OS/Arch: linux/arm64`, Engine 27.5.1; `kiri boot --pings 2` boots and stops the Linux VM | **Observed** |
| Boot a non-Linux guest OS | `runtime.py:210-217` fails preflight for any `environment.os` other than `linux` | **Not available** (fails closed) |
| GPU / render-node access | `runtime.py:301-325` passes no `--gpus`, `--device`, or render-node mount; no committed Kiri evidence of GPU in the guest VM | **No evidence** |
| Native controller passthrough | `runtime.py:224-225` rejects `gamepads` without a browser player: "Kiri gamepad passthrough is unverified" | **Not available** |
| Native display/audio transport out of the container | Only output path is a loopback-published HTTP port serving a browser player (`runtime.py:220-223`, `:312`) | **Browser-local only** |
| Game launch, input, display E2E | `docs/OVERALL-REVIEW.md` E1 and line 18: no report, frame capture, or input evidence committed | **Not demonstrated** (even for NES) |
| Image inventory | `docs/PS3-ADAPTER-FEASIBILITY.md`: NES/SNES Game Composer images, BuildKit, `ubuntu:24.04`; no PS3/RPCS3 image; runtime never fetches emulator images itself | **Observed, no PS3 image** |

## Blocker adjudication

| Target | Blocker | Does Kiri capability lift it? | Ruling |
| --- | --- | --- | --- |
| **Linux guest** | Only admitted guest. Playability still needs launch → input → display evidence. | Partly: Kiri provides the container lifecycle (observed). It does not supply the gameplay evidence. | **Admitted by preflight; playability INCONCLUSIVE.** |
| **Windows guest** | `runtime.py:213-217` rejects it; Kiri runs Linux containers only. | No. Kiri's Windows *host* support (beta, vendor tier, via WSL2) is a host fact and still yields Linux containers. | **Blocked. Stands.** |
| **macOS guest** | Rejected by the same check. | No. The macOS host's Kiri VM is Linux (`linux/arm64`), not a macOS guest. | **Blocked. Stands.** |
| **SteamOS guest** | Rejected by the same check; SteamOS *host* is `UNKNOWN` in the matrix. | No. Linux ancestry does not make a Linux container a SteamOS guest, and no Kiri command has run on a Deck. | **Blocked. Stands** (host: UNKNOWN, guest: unsupported). |
| **PS3** | No PS3 runtime path, emulator core, manifest, image, or legal fixture; EmulatorJS covers PSX only, not PS3/RPCS3. | No. Even if an RPCS3 Linux image were built and Kiri started it, the adapter gives that container no GPU, no controller passthrough, and no native display transport, so RPCS3 could not render or take input through Game Composer. There is no committed evidence that the Kiri VM exposes a GPU at all. | **Blocked. Stands.** Container startup would be a lifecycle fact, not PS3 capability. |

## Why "RPCS3 in a Kiri container" is not a shortcut

It looks tempting because RPCS3 runs on Linux and Kiri runs Linux. Four independent gaps make it non-viable on current evidence, and each would need its own proof:

1. **GPU.** RPCS3 needs Vulkan (or OpenGL) on a real GPU. The adapter forwards no device, and no committed evidence shows the Kiri VM offering one. Software rendering is not a tested or accepted substitute.
2. **Input.** The runtime rejects non-browser gamepads (`runtime.py:224-225`). There is no host-to-container controller path.
3. **Display.** The only output Game Composer supports is a browser player on a loopback HTTP port. RPCS3 renders natively; nothing streams its frames to the client.
4. **Assets.** Firmware and titles must be supplied by the operator and must not be fetched or committed (`specs/game-compose-v0.1.md` asset policy). No legal fixture exists in the repo.

So the accepted design is still the one in `docs/PS3-GUEST-ADJUDICATION.md`: PS3 is a future **external host adapter** with its own pinned host, RPCS3 build, and GPU/driver. It is not a Kiri guest OS, an EmulatorJS core, or a flag on the current container adapter.

## What would change a ruling

| Ruling | Evidence that would move it |
| --- | --- |
| Linux playability INCONCLUSIVE → PASS (per title/host) | A completed `tests/e2e-strategy/REPORT_TEMPLATE.md` run: raw before/after frames with hashes, deterministic input causing a visible change, named host/browser/runtime. |
| Windows/macOS/SteamOS guest blocked | A runtime that actually boots that guest OS, plus the same launch → input → display bundle on it. A Kiri release note alone is not enough. |
| SteamOS host UNKNOWN → SUPPORTED | `kiri version` and `kiri ps` succeeding on a Steam Deck, as written in `docs/PLATFORM-MATRIX.md`. This still says nothing about a SteamOS *guest*. |
| PS3 blocked → adapter accepted (one title/host) | The correlated launch + input + display run bundle in `docs/PS3-ADAPTER-FEASIBILITY.md`, from an external RPCS3 host adapter, with operator-supplied assets recorded by hash only. |

## Scope and limits

- This file is documentation. It changes no code, schema, manifest, or Kiri state.
- Host evidence is from one macOS `darwin/arm64` machine. Windows and Linux host rows are vendor-tier, not executed here.
- Statements about RPCS3 hardware needs are general background; they do not count as evidence about this repo, and nothing here was tested against RPCS3.
