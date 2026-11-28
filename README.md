# Game Composer

Game Composer turns a single `gamecomposer.yml` file into a repeatable local game setup. The manifest declares the target OS/environment, where the emulator and game come from (a local path or a URL), and the config, resources, and controls. The `gamecompose` CLI provisions the sandbox and manages its lifecycle with `up`, `status`, and `down`.

**Runtime:** Kiri. Game Composer does **not** use Docker — there is no Docker daemon, Compose file, or container image to install.

> **Verification status:** This repository is being built in parallel and no end-to-end launch was run for this documentation. Nothing below is a claim that a given emulator/game combination is playable. See [Verification status](#verification-status).

## What you need

| Requirement | Notes |
| --- | --- |
| Host OS | Windows, macOS, Linux, or SteamOS is in scope. Exact support and host prerequisites are **UNKNOWN until verified** — see `docs/PLATFORM-MATRIX.md`. |
| Kiri runtime | Kiri is the sandbox runtime Game Composer targets. Installation steps, version, and host commands are **UNKNOWN** here; use the platform matrix for verified commands. |
| `gamecompose` CLI | Available on your `PATH` (distribution/install method is **UNKNOWN** until packaging lands). |
| Emulator and game | Available as a local path or a downloadable URL that the sandbox can reach. |

## Quickstart

From a directory of your choosing:

1. **Create a manifest** named `gamecomposer.yml` (example below).
2. **Bring the sandbox up:** `gamecompose up`
3. **Check its state:** `gamecompose status`
4. **Tear it down:** `gamecompose down`

### Example `gamecomposer.yml`

```yaml
version: 1
name: my-local-setup

environment:
  os: linux                 # windows | macos | linux | steamos

emulator:
  name: retroarch
  source:
    type: path              # path | url
    path: ./bin/retroarch

game:
  name: my-game
  source:
    type: url               # path | url
    url: https://example.com/games/my-game.zip

config:
  fullscreen: true

resources:
  cpu: 2
  memory_mb: 2048

controls:
  keyboard:
    start: Enter
  gamepad:
    enabled: true
```

This example is **illustrative**. It shows the intended shape of the manifest; the normative field list, accepted values, and units belong to `docs/GAMECOMPOSER-SPEC.md`. Where the two differ, the spec wins.

For a local game, set `game.source.type: path` and `game.source.path`, for example `./roms/my-game.zip`. For a local emulator, point `emulator.source.path` at the binary on the host or at a path inside the mounted workspace.

## Manifest sections at a glance

| Section | Purpose |
| --- | --- |
| `environment` | Target OS/environment (`windows`, `macos`, `linux`, `steamos`). |
| `emulator` | Emulator to run, with a `source` that is a local `path` or a `url`. |
| `game` | Game to load, with a `source` that is a local `path` or a `url`. |
| `config` | Emulator/runtime settings passed into the sandbox. |
| `resources` | Compute and storage budget for the sandbox. |
| `controls` | Keyboard and gamepad input mappings. |

See [the user guide](docs/user-guide.md) for field-by-field notes, examples, and troubleshooting.

## CLI lifecycle

| Command | Intended behavior |
| --- | --- |
| `gamecompose up` | Read `gamecomposer.yml`, provision the Kiri sandbox, then start the configured emulator and game. |
| `gamecompose status` | Report the current state of the sandbox and the manifest it belongs to. |
| `gamecompose down` | Stop the sandbox and release its resources. |

The table describes the **target** lifecycle, not verified CLI output. Options, flags, and exact messages are implementation-defined; check `gamecompose --help` once the CLI is available. The CLI and runtime live outside this documentation change.

## Verification status

- No launch, input, display, or gamepad test was performed here.
- **Playability is not claimed.** A successful `gamecompose up` has not been demonstrated end to end.
- OS support, Kiri commands, manifest validation, and CLI flags are marked UNKNOWN where they were not verified.
- Companion docs (`GAMECOMPOSER-SPEC.md`, `PLATFORM-MATRIX.md`, `PLAYER-UX.md`, `REVIEW-NOTES.md`) are authored in parallel and should be consulted for the authoritative details.

## Related documents

- [User guide](docs/user-guide.md) — manifest fields, examples, CLI, troubleshooting
- `docs/GAMECOMPOSER-SPEC.md` — normative manifest schema and lifecycle contract
- `docs/PLATFORM-MATRIX.md` — Kiri/OS compatibility and the commands that would prove it
- `docs/PLAYER-UX.md` — browser/gamepad player experience contract
- `docs/REVIEW-NOTES.md` — independent review and open risks
