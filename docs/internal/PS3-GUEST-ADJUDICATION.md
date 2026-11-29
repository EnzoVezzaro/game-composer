# PS3 and guest OS adjudication

**Decision:** Game Composer currently has evidence for Linux guest environments only. Windows, macOS, and SteamOS are schema-recognized guest labels, but Kiri does not boot those guests through this runtime. PS3 is not an available guest or emulator target. No guest-platform or PS3 playability PASS is established here.

## Keep host OS separate from guest OS

The `os` field in `specs/game-compose.schema.json` (line 83) has the enum `linux`, `windows`, `macos`, and `steamos`. This enum describes values a manifest may express; it does not certify that the runtime can realize each value. `gamecomposer/runtime.py::_capability_check` (lines 210–217) reads that guest value and fails preflight whenever it is not `linux`, with the explicit message that Kiri does not boot Windows, macOS, or SteamOS guests. Thus only Linux guest runs pass this capability gate.

Kiri **host** support is a separate question. `docs/PLATFORM-MATRIX.md` documents Kiri host compatibility: Windows (beta), macOS, and Linux are supported at the stated evidence tiers, while SteamOS remains unknown. In particular, the matrix's macOS local evidence reports a `darwin/arm64` client and a `linux/arm64` Kiri engine. A supported host or a running container on that host does not make the host OS a supported guest and does not prove a game launched, accepted input, or displayed frames. The matrix's playability boundary explicitly requires launch, input, and display evidence on the OS being claimed.

## Guest target findings

| Requested guest target | Adjudication | Exact blocker / evidence |
| --- | --- | --- |
| Linux | Only guest OS currently admitted by the runtime preflight; this is not a blanket game-playability PASS. | Runtime capability check permits `linux`; any particular game's launch, input, and display still need evidence. |
| Windows | Unsupported as a guest in the current runtime. | `_capability_check` rejects `windows` before execution because Kiri runs Linux container environments and does not boot Windows guests. Kiri's documented Windows host support is not guest support. |
| macOS | Unsupported as a guest in the current runtime. | `_capability_check` rejects `macos` for the same Linux-container-only runtime boundary. Kiri's macOS host and Linux VM evidence does not constitute a macOS guest. |
| SteamOS | Unsupported as a guest in the current runtime; SteamOS host support is also `UNKNOWN` in the platform matrix. | `_capability_check` rejects `steamos`; Kiri does not boot SteamOS guests. Linux ancestry or a Linux Kiri host is not evidence of a SteamOS guest. |
| PlayStation 3 (PS3) | Not implemented or verified as a target. | There is no PS3 guest OS/runtime path, PS3-capable emulator core, PS3 manifest or image, or supplied PS3 game/firmware fixture in the evidence documented by `docs/PS3-ADAPTER-FEASIBILITY.md`. EmulatorJS's documented PlayStation support is original PSX, not PS3/RPCS3. Kiri container startup alone supplies neither RPCS3 nor its GPU, controller, and display integration. |

The current local `kiri image ls` inventory was inspected for this adjudication. It lists Game Composer NES and SNES images, BuildKit, and `ubuntu:24.04`; it lists no PS3/RPCS3 image. These images corroborate the documented inventory in `docs/PS3-ADAPTER-FEASIBILITY.md`; image presence alone would not establish playability in any case.

## Accepted design for PS3

Treat a future RPCS3 integration as an explicit **external host adapter/capability**, not as a Kiri guest OS, an EmulatorJS core, or an implicit feature of the current container adapter. The adapter must identify its host, RPCS3 version/build, GPU/driver, operator-supplied game and required system assets, and input/display transports. Do not commit proprietary game, firmware, or key material.

Acceptance requires one correlated run proving all three parts:

1. **Launch:** reproducible adapter configuration and launch request, RPCS3 process/session identity, host details, asset provenance and hashes, and logs showing the selected title booted.
2. **Input:** timestamped controller input receipt and application in RPCS3, including a visible in-game state change tied to input and release.
3. **Display:** timestamped RPCS3 host output and frames received by the Game Composer client/display surface, with moving output during the same run and resolution/transport details.

Until launch, input, and display are all demonstrated in the same reproducible run, the external adapter remains unverified and PS3 playability remains unproven. A pass for one title and host would support only that evidenced combination, not general PS3 compatibility or performance. The detailed evidence requirements are recorded in `docs/PS3-ADAPTER-FEASIBILITY.md`.
