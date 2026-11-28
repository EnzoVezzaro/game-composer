# Game Composer user guide

This guide explains how to write a `gamecomposer.yml` manifest and drive its lifecycle with `gamecompose`. It is written for people who want to describe a game setup once and run it on a Kiri sandbox.

> **Read this first:** Game Composer uses the **Kiri runtime**, not Docker. No end-to-end launch was run while writing this guide, so every behavior described here is the **intended** behavior. Playability is **not** claimed. Items that were not verified are marked **UNKNOWN**. The authoritative schema is `docs/GAMECOMPOSER-SPEC.md`; where this guide disagrees with it, the spec wins.

## 1. Before you start

| Item | What to expect |
| --- | --- |
| Manifest file | A YAML file named `gamecomposer.yml` in your working directory. |
| Host OS | Windows, macOS, Linux, and SteamOS are the four environments named by the product. Actual support per OS is **UNKNOWN until verified** in `docs/PLATFORM-MATRIX.md`. |
| Kiri runtime | Must be available on the host. Kiri install commands, required version, and host capabilities are **UNKNOWN** here; see `docs/PLATFORM-MATRIX.md` for commands that would prove support. |
| `gamecompose` CLI | The command used for `up`, `status`, and `down`. Flags and output are implementation-defined (**UNKNOWN** until the CLI ships). |
| Emulator and game files | Each must be reachable as a **local path** or a **URL**. Download permissions and checksums are **UNKNOWN**. |

No Docker installation is required or used.

## 2. The `gamecomposer.yml` manifest

### Minimal example

```yaml
version: 1
name: my-local-setup

environment:
  os: linux

emulator:
  name: retroarch
  source:
    type: path
    path: ./bin/retroarch

game:
  name: my-game
  source:
    type: path
    path: ./roms/my-game.zip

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

### Field reference

The table describes the **intended** meaning of each section. Field names and units are illustrative until the schema spec is authoritative.

| Field | Intended meaning | Status |
| --- | --- | --- |
| `version` | Manifest format version. The example uses `1`. | Illustrative |
| `name` | Human-readable name for this setup. | Illustrative |
| `environment.os` | Target operating system: `windows`, `macos`, `linux`, or `steamos`. | Acceptance target; per-OS support UNKNOWN |
| `emulator.name` | Label for the emulator. | Illustrative |
| `emulator.source.type` | `path` for a local file or directory, `url` for a remote artifact. | Acceptance target |
| `emulator.source.path` / `.url` | The actual location; use the field matching `type`. | Illustrative |
| `game.name` | Label for the game. | Illustrative |
| `game.source.type` | `path` or `url`, as with the emulator. | Acceptance target |
| `game.source.path` / `.url` | Location of the game file or archive. | Illustrative |
| `config` | Settings handed to the emulator/runtime, e.g. display options. | Keys UNKNOWN |
| `resources` | Sandbox budget such as CPU count, memory, and storage. | Units and limits UNKNOWN |
| `controls` | Keyboard and gamepad input mappings. | Accepted mapping keys UNKNOWN |

### Local path vs URL sources

- **Local path:** use `type: path` and put the path in `path`. Relative paths are shown relative to the manifest directory in the examples; confirm the resolution base against the CLI implementation (**UNKNOWN**).
- **URL:** use `type: url` and put the address in `url`. The manifest should reference a stable, downloadable artifact. Whether the runtime verifies checksums or caches the download is **UNKNOWN**.

Both source styles are part of the required manifest contract. Mixing them (local emulator, URL game, or the reverse) is expected to be valid, but that combination has not been tested here.

### Config, resources, and controls

- `config` is where per-setup settings live (for example, fullscreen mode). Treat the keys in the example as placeholders until the schema spec lists the supported ones.
- `resources` expresses how much CPU, memory, and storage the sandbox should get. Do not assume the example units are the final ones.
- `controls` describes keyboard and gamepad input. The player-facing side of input mapping is covered in `docs/PLAYER-UX.md`; exact accepted control names are **UNKNOWN** here.

## 3. Lifecycle with `gamecompose`

Run these commands from the directory containing `gamecomposer.yml`, unless your CLI supports a manifest flag (flags are **UNKNOWN**; check `gamecompose --help`).

### Start

```sh
gamecompose up
```

Intended behavior: validate the manifest, provision the Kiri sandbox, make the configured emulator and game available inside it, and start the session. Exit codes, detach/foreground behavior, and startup logs are **UNKNOWN** until the CLI is implemented.

### Inspect

```sh
gamecompose status
```

Intended behavior: report whether a sandbox for this manifest exists and what state it is in (for example starting, running, or stopped), plus which manifest it came from. Output format and JSON support are **UNKNOWN**.

### Stop

```sh
gamecompose down
```

Intended behavior: stop the sandbox and release its resources. Whether guest state is preserved for a later `up` is **UNKNOWN**.

## 4. Worked examples

### Local emulator and local game

```yaml
version: 1
name: offline-setup
environment:
  os: macos
emulator:
  name: local-emulator
  source:
    type: path
    path: ./tools/emulator
game:
  name: local-game
  source:
    type: path
    path: ./games/demo.zip
config:
  fullscreen: false
resources:
  cpu: 2
  memory_mb: 1024
controls:
  gamepad:
    enabled: true
```

### Local emulator and URL game

```yaml
version: 1
name: downloaded-game
environment:
  os: linux
emulator:
  name: local-emulator
  source:
    type: path
    path: ./tools/emulator
game:
  name: remote-game
  source:
    type: url
    url: https://example.com/games/demo.zip
config:
  fullscreen: true
resources:
  cpu: 4
  memory_mb: 2048
controls:
  keyboard:
    start: Enter
```

Both examples are illustrative. They have not been launched, so they are not evidence that the emulator and game work together.

## 5. Troubleshooting

| Symptom | What to check |
| --- | --- |
| `gamecompose` is not found | The CLI must be installed and on `PATH`; packaging is **UNKNOWN** until it lands. |
| Manifest not picked up | Confirm the filename is `gamecomposer.yml` and that you are in the expected working directory. Manifest discovery rules are **UNKNOWN**. |
| Unsupported OS | Compare your host with `docs/PLATFORM-MATRIX.md`. OS rows are UNKNOWN until verified. |
| Kiri fails to provision | Kiri availability and host prerequisites are **UNKNOWN**; use the exact Kiri commands in the platform matrix to prove support. |
| URL source fails | Check the URL is reachable from the host and that the artifact format is one the runtime accepts (**UNKNOWN**). |
| No display or no input | That is an end-to-end failure, not something this guide can resolve. See `docs/PLAYER-UX.md` for the player contract and required E2E checks. |

Do not interpret a successful `up` alone as evidence of playability. Launch, input, and display must be verified end to end.

## 6. Verification status and limits

- This guide documents the intended manifest and lifecycle; it is **not** a verified runtime report.
- No E2E launch, input injection, or display capture was performed. Playability is **not** claimed for any example.
- Kiri specifics, exact CLI flags, config keys, resource units, and control names are marked UNKNOWN where they were not established.
- Normative details live in `docs/GAMECOMPOSER-SPEC.md` (schema), `docs/PLATFORM-MATRIX.md` (OS/Kiri), and `docs/PLAYER-UX.md` (player experience).
