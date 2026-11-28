# Platform swarm — host OS vs guest OS

**Status (2026-11-28):** evidence-bounded documentation only. This note reuses evidence already recorded in this workspace; no Kiri command was run to produce it, and in particular no Kiri restart, `boot`, or `stop` was performed.

**Scope discipline.** This document keeps two questions strictly separate, because conflating them produces false support claims:

- **Host OS** — the machine that runs the Kiri engine (the Docker-API-compatible container runtime used to compose and run Game Composer workloads). Host support means the engine installs and serves its API there.
- **Guest OS** — the environment a manifest asks the runtime to execute, i.e. the `os` value in `specs/game-compose.schema.json`. Guest admission means the runtime preflight capability gate accepts that value.

Neither question is a game-playability claim. Playability requires launch → input → display evidence on the OS being claimed, as stated in the playability boundary of `docs/PLATFORM-MATRIX.md`.

## HOST OS — the machine running Kiri

Evidence bar for this note: **PROVEN** requires a command actually executed on that host in this workspace. A vendor statement alone is **UNKNOWN** here. Vendor host claims are cross-referenced from `docs/PLATFORM-MATRIX.md` but are not independently reproduced for this note.

| Host OS | Status | Basis |
| --- | --- | --- |
| **macOS** | **PROVEN** | Local evidence recorded in `docs/PLATFORM-MATRIX.md` on `darwin/arm64`: `kiri version` showed a `darwin/arm64` client and a Kiri engine (`27.5.1`) at `linux/arm64`, Kiri `0.2.2`; `kiri boot --pings 2` booted the guest and shut it down; `kiri ps` listed running containers. Reproduced here by citation only, not rerun. |
| **Linux** | **UNKNOWN** | No Kiri command was executed on a Linux host in this workspace. `docs/PLATFORM-MATRIX.md` records a vendor-side support statement for systemd Linux (`kiri.service`, socket at `/run/kiri/docker.sock`), but that is a vendor claim, not local proof, so this note does not promote it to PROVEN. |
| **Windows** | **UNKNOWN** | No Kiri command was executed on a Windows host in this workspace. `docs/PLATFORM-MATRIX.md` records a vendor-side beta statement (engine in WSL2 behind `kiri-win.exe`, named pipe `\\.\pipe\kiri`), unverified locally here. |
| **SteamOS** | **DOCS SCOPE ONLY** | SteamOS exists in this repository only as a documentation topic: an `UNKNOWN` row in `docs/PLATFORM-MATRIX.md` and a schema-recognized guest label that preflight rejects (below). No Kiri command has been run on SteamOS hardware, so no host status is asserted. |

### What the macOS proof does and does not show

The recorded `kiri version` output describes a `darwin/arm64` **client** driving a `linux/arm64` **Kiri engine** in a Linux VM. That is evidence of a supported macOS *host* with a Linux engine/guest — it is not evidence of a macOS *guest*, and it does not show any game launched, accepting input, or displaying frames. `kiri update --check` returned `io: Invalid argument (os error 22)` on that host; that is an update-feed check, not an engine-health signal, and is not used as evidence.

## GUEST OS — the environment the manifest requests

The schema enum (`specs/game-compose.schema.json`, line 83) is `["linux", "windows", "macos", "steamos"]`. That enum is the set of labels a manifest *may express*; it does not certify that the runtime can realize each value. The runtime preflight capability check (`gamecomposer/runtime.py::_capability_check`, as recorded in `docs/PS3-GUEST-ADJUDICATION.md`) reads the guest value and fails preflight for every value other than `linux`, with the explicit note that Kiri does not boot Windows, macOS, or SteamOS guests.

| Guest label | Schema-recognized | Admitted by preflight | Honest status |
| --- | --- | --- | --- |
| `linux` | yes | **yes** | Only guest OS admitted by the capability gate. Not a blanket playability PASS: launch, input, and display still need evidence per game. |
| `windows` | yes | no | Rejected by preflight; the runtime starts Linux container environments, not Windows guests. Documented Windows *host* support is not Windows *guest* support. |
| `macos` | yes | no | Rejected by preflight; the macOS host with a Linux VM is not a macOS guest. |
| `steamos` | yes | no | Rejected by preflight; Kiri does not boot SteamOS guests, and SteamOS host status is `UNKNOWN` / docs-scope only. |

Consequence: **only `linux` is admitted as a guest**, and even that admission is a preflight result, not proof that any game runs.

## PS3 — BLOCKED / UNKNOWN

PS3 is **not** admitted as a guest, is not a schema `os` label, and is not an available guest or emulator target. Honest status: **BLOCKED / UNKNOWN** — no PS3 playability, feasibility, or adapter PASS is claimed here.

Documented blockers (from `docs/PS3-ADAPTER-FEASIBILITY.md` and `docs/PS3-GUEST-ADJUDICATION.md`):

- No PS3 guest OS/runtime path: the configured Kiri adapter starts Linux containers, not a PS3 console or remote GUI session.
- No PS3-capable emulator core: EmulatorJS documents PlayStation/PSX (original PlayStation), not PS3/RPCS3; labeling a PSX configuration “PS3” does not add PS3 emulation.
- No PS3 manifest, image, game, firmware, or key material: the local Kiri image inventory lists Game Composer NES/SNES images, BuildKit, and `ubuntu:24.04`, with no RPCS3/PS3 image. The repo supplies no legal PS3 fixture and forbids fetching or redistributing ROMs, BIOS, keys, firmware, or proprietary system files.
- A supported Linux host or a running container is not PS3 support; no host row above implies PS3 capability.

Path to any future claim: treat RPCS3 as an explicit **external host adapter/capability** with pinned version/build, host OS/architecture, GPU/driver, operator-supplied assets with provenance and hashes, and named input/display transports. Acceptance requires one correlated run demonstrating **launch** (boot logs, process/session identity, asset hashes), **input** (timestamped receipt and in-game state change), and **display** (timestamped host frames received by the client with moving output). Until all three are shown in the same run, PS3 remains BLOCKED/UNKNOWN; a pass for one title and host would not establish general PS3 compatibility.

## Evidence and honesty notes

- Host and guest status are reported independently; no value from one column is used to justify the other.
- Only locally executed commands count as PROVEN for this note. Vendor-documented support and documentation mentions are labeled as such and carry no proof weight here.
- This document adds no new runtime evidence and performed no Kiri restart; it only organizes previously recorded evidence under a strict separation rule.
- No game playability is claimed for any host or guest OS in this note.

## Sources (all local to this repository)

- `docs/PLATFORM-MATRIX.md` — Kiri host compatibility, local evidence, and playability boundary.
- `docs/PS3-GUEST-ADJUDICATION.md` — guest OS adjudication and schema/preflight boundary.
- `docs/PS3-ADAPTER-FEASIBILITY.md` — PS3 blockers and the external RPCS3 adapter acceptance path.
- `specs/game-compose.schema.json` — manifest `os` enum (line 83).
- `gamecomposer/runtime.py::_capability_check` — preflight capability gate (as recorded in `docs/PS3-GUEST-ADJUDICATION.md`).
