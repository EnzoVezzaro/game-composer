# Kitty host and guest platform matrix

This document separates the computer that runs Kitty (the **host**) from the operating system inside a Kiri sandbox (the **guest**). Linux is the target host and the only guest OS in scope. macOS is the current development host, where Kiri runs through its VM. Kiri keeps its name. Host compatibility, sandbox creation, and game playability are separate claims.

## Host operating systems

| Host OS | Status | Evidence | Scope |
|---|---|---|---|
| Linux | **NOT_CHECKED** | No real Linux-host run recorded for this project. | Linux is the target host; Linux guest support does not establish Linux host compatibility. |
| macOS (development host) | **OBSERVED** | Local Kiri 0.2.2 client reported `darwin/arm64`; `kiri boot --pings 2` and `kiri ps` succeeded in the recorded workspace evidence. | Development environment only. This does not prove Linux-host compatibility or emulator-in-sandbox playability. |

Windows and SteamOS hosts are out of scope for now.

## Guest operating system

| Guest OS | First milestone | Evidence / boundary |
|---|---|---|
| Linux | **TARGET: Linux only** | The runtime adapter launches Linux container guests. A target declaration is not proof that an emulator/game is playable. |
| Windows, macOS, SteamOS | **OUT OF SCOPE** | No guest launch or playability claim for these operating systems. |

## Playability boundary

A playability claim must be tied to a named host, guest image, emulator and game digests, Kiri version, and real observations of launch, input-correlated display, audio, saves, and teardown. Starting a container, serving a player page, fetching assets, or receiving HTTP 200 is not a game-session pass.

The current NES desktop evidence is browser-side emulation: JSNES runs in the host browser while the sandbox serves assets. The independent `docs/internal/MVP-SANDBOX-GATE-AUDIT.md` audit in the `kitty-mvp-gate-audit` worktree found that this does **not** meet the in-sandbox emulator gate. No sandboxed emulator playability pass is claimed here.

## Registry attestations

Registry attestations bind the manifest/template digest, image digest, emulator digest, game digest, and runner identity. Treat these records as **PROVENANCE only**: they establish which inputs and runner were associated with an artifact. They do not establish correctness, successful launch, input handling, display, audible audio, save persistence, teardown, or playability.

## Evidence labels

- **OBSERVED** — directly inspected or executed and recorded for the stated environment.
- **REPORTED** — stated in an existing report or document but not independently rerun here.
- **UNKNOWN** — no qualifying evidence recorded.
- **NOT_CHECKED** — an in-scope environment has no qualifying run recorded.
- **BLOCKED** — the check cannot proceed until a stated dependency is resolved.

See [acceptance tracking](internal/acceptance.md) for the per-host NES and SNES evidence grid.
