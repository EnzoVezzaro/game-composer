# PS3 adapter feasibility: blocked pending an external RPCS3 host

**Finding:** this checkout cannot launch a PS3 game. It has no PS3-capable emulator core, PS3 game/firmware assets, PS3 manifest, or PS3 Kiri image. The configured runtime launches Linux containers; EmulatorJS is a browser frontend whose documented systems include original PlayStation (PSX), not PlayStation 3. This is an evidence report, not a playability claim.

## Reproduce the repository evidence

Run from the repository root:

```sh
# No PS3/RPCS3-named source, configuration, or assets in tracked/worktree files.
rg --files --hidden -g '!.git/**' -g '!**/__pycache__/**' \
  | rg -i '(^|/)([^/]*(ps3|rpcs3)[^/]*|[^/]*\.(iso|pkg|rap|pup|elf))$' || true
rg -n -i '(ps3|playstation.?3|rpcs3)' . \
  --glob '!**/.git/**' --glob '!**/__pycache__/**' || true

# Enumerate all manifests and emulator/core/image declarations; only NES/SNES examples exist.
rg --files --hidden -g '!.git/**' -g '*gamecomposer*.yml' -g '*manifest*.yml' -g '*manifest*.yaml'
rg -n -i '(emulator|core|image:|game:|assets:|systemAssets:|playstation|ps3|rpcs3)' \
  gamecomposer.yml examples specs/game-compose-v0.1.md specs/game-compose.schema.json

# Check the actual local Kiri image inventory (requires a running Kiri installation).
kiri image ls
```

At report time, the filename and content searches returned no PS3/RPCS3 title, firmware, or disc/game asset hits. Manifest discovery returned the root manifest and NES/SNES examples only; declarations point to the NES and SNES browser setups, not RPCS3. `kiri image ls` showed Game Composer NES/SNES images, BuildKit, and Ubuntu, and no RPCS3/PS3 image. The runtime does not download an emulator image automatically: a manifest must name an image or a build context.

The absence of a **legal redistributable PS3 game** is intentionally scoped: the repo has no PS3 title, provenance, or redistribution license to inspect, and no PS3 manifest references a game. This proves there is no repo-supplied legal fixture; it does not claim that no separately licensed homebrew/authorized title exists. The spec also requires game and system assets to be operator supplied and forbids Game Composer from fetching or redistributing ROMs, BIOS, keys, firmware, or proprietary system files (`specs/game-compose-v0.1.md`, asset policy and example).

## Why EmulatorJS does not satisfy PS3

EmulatorJS documentation lists **PlayStation/PSX** and its PSX cores (`pcsx_rearmed` and `mednafen_psx_hw`); PSX is the original PlayStation generation. It does not list PS3 or an RPCS3 core. Its browser frontend and WebAssembly cores therefore cannot launch RPCS3, which is a separate native PS3 emulator. Selecting a PSX core or labeling a PSX configuration “PS3” would not add PS3 emulation. See [EmulatorJS supported systems](https://emulatorjs.org/docs/systems/) and [its PlayStation (PSX) core page](https://emulatorjs.org/docs/systems/playstation/).

There is a separate runtime boundary: `gamecomposer/runtime.py::_capability_check` rejects guest OS values other than `linux`, and the current Kiri adapter starts containers, not a PS3 console or a remote GUI session. An external RPCS3 host could be Linux-based, but that alone does not make container startup, GPU access, controller forwarding, or display/audio transport work.

## Exact acceptance path for an external RPCS3 host adapter

Implement and evaluate this as an explicit host adapter/capability, not as an EmulatorJS core or an implicit Kiri feature. Keep the PS3 game, firmware, keys, and licenses operator supplied; record their provenance and hashes without committing proprietary files. Pin the RPCS3 host version/build and host OS/architecture, and name the exact host and display/input transport.

Before any playability statement, produce one reproducible run bundle containing:

1. **Launch evidence:** adapter configuration and normalized launch plan; RPCS3 version/build; host OS/architecture and GPU/driver; game and required system-asset hashes/provenance; exact RPCS3 launch command or API request; timestamped RPCS3 process/session identity; logs showing the selected title booted. Redact secrets and do not include proprietary assets.
2. **Input evidence:** identify the physical/controller source and mapping, then capture timestamped host-side receipt and RPCS3-side application of at least one button press, one directional/analog change where applicable, and release. Show a visible in-game state change tied to those inputs. A declared mapping or “connected” indicator alone is insufficient.
3. **Display evidence:** capture the RPCS3-rendered frame at the host and the frame received by Game Composer's client/display surface, with timestamps, resolution, and measured frame/transport details. Show continuous moving output during the same run; a process log, static screenshot, browser player page, or HTTP 200 alone is insufficient.
4. **Correlated artifact and limits:** retain command/configuration, relevant logs, short raw screen recording of the same launch/input/display run, hashes of artifacts, and observed failures/limitations. Report only the capabilities evidenced. Audio, save persistence, stability, latency, and broad game compatibility remain unverified until separately exercised.

**Acceptance decision:** launch + input + display evidence are all required to accept the external adapter's minimum interactive video path. Until then the adapter is unverified and PS3 playability is not established. Passing this gate for one title and host does not claim general RPCS3 compatibility or performance.
