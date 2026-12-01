# Changelog

All notable changes to Kitty are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Manifest and SDK support for each source kind as either a local path or a pinned URL, with matching Library and Create-flow controls.
- A prototype remote phone pad using a Cloudflare quick tunnel. It remains a prototype and is not a general remote-play feature.
- Registry round-two retest and evidence updates; those records do not establish game playability.

### Changed

- Aligned Python, npm CLI, desktop, and SDK package version metadata at 0.3.0.
- Updated the Create flow and Library to choose local paths or pinned URLs for consoles, games, controllers, and templates.
- Reworked public README and docs, moved internal handoffs and evidence under `docs/internal/`, and documented third-party notices and ROM license texts.
- Updated the player shell and registry documentation after removing `registry-staging/`; the public registry is the catalog source.

### Fixed

- N64 image data is now included in the Python wheel, with a regression check for the isolated package contents.
- Prevented QR join tokens from being written to saved tunnel evidence and enabled TCP_NODELAY in the tunnel pad test client.
- Tightened the landing page's mobile layout and polished the desktop Create flow.

### Acceptance notes

- Game-playability acceptance has **not passed**; the evidence matrix remains unknown/inconclusive.
- Linux-host support has not been checked. Windows and SteamOS remain out of scope.
- Physical phone, physical gamepad, and Safari behavior remain unverified. The tunnel is a prototype.

### Removed

- `registry-staging/` and the code that merged it into the catalog. The public [game-composer-registry](https://github.com/EnzoVezzaro/game-composer-registry) is the catalog source. Three staged games whose licence came from a bundling repo, not their authors, are no longer offered. The player shell regenerates the registry's console pages with `--registry-dir`.
- `.taste-skill/` design-tool working files.

## [0.3.0] - 2026-12-01

### Added

- Python manifests accept local paths or SHA-256-pinned HTTPS URLs for emulator and game assets, controller profiles, extra mounts, and templates; `kitty up` resolves local sources and downloads and verifies URL assets at startup.
- Python Library APIs can add games, emulator cores or build folders, and controller profiles from local files/folders or pinned URLs. Template APIs accept local folders or pinned remote manifests and carry their source files into new projects.
- The built-in N64 emulator image is included in the Python wheel, so installed CLI users can access its complete build context and verified image assets.

### Changed

- Removed `registry-staging/` and its catalog merge. The Python registry client now reads the pinned public registry and adds built-in N64 entries locally; three staged games with license provenance from a bundling repository rather than their authors are no longer offered.

### Fixed

- Corrected the Python wheel's N64 package data and strengthened the isolated installed-wheel regression to verify all three packaged image files against their expected hashes and paths.

## [0.2.1] - 2026-11-29

### Changed

- The Python CLI `kitty-game-composer` and the npm launcher `@kitty-game-composer/cli` are both versioned 0.2.1, matching the desktop release.

- The desktop app reads the public registry from the pinned `2026.11.29` commit (`ecdb90a4`) with its SHA-256, instead of the original `v1.0.0` pin. Discover loads the catalog at runtime with 83 entries after local N64 entries are added.
- The macOS arm64 build is versioned 0.2.1 and carries the current registry pin.

### Added

- Public docs pages on the landing, generated from the repo Markdown.
- Python CLI published on PyPI as `kitty-game-composer` 0.2.0 and npm launcher published as `@kitty-game-composer/cli` 0.2.0.

### Added before the 0.2.1 tag

- `kitty` command. The Python distribution is renamed from `game-composer` to `kitty-game-composer` (0.2.0), with full PyPI metadata and a wheel that holds only the `gamecomposer` package. `kitty --version` prints the installed version. The previous command names and the `*-desktop` scripts stay as aliases.
- npm launcher `@kitty-game-composer/cli` 0.2.0 in `cli-npm/`. It finds the Python CLI (a Python `kitty` on `PATH`, then `python -m gamecomposer.cli`) and forwards arguments, stdio and the exit code, or prints the `pipx install kitty-game-composer` hint and exits `127`. No dependencies, install scripts or network calls.
- CI jobs for the npm launcher tests and for building, checking and smoke-testing the Python wheel.
- SDK 0.3.0 (not yet published): registry types for the expanded public registry (`ConsoleEntry.core`, `GameRom`, `ControllerEntry.virtual`, license fields) and helpers `entryPlatforms`, `filterEntries`, `defaultController`, `registryIndexUrl`, `REGISTRY_REPO`. Backward compatible with 0.2.0.
- `registry` CLI subcommands: `ls [--kind] [--platform]`, `search <text>`, `show <id>`, `refresh` and `platforms`, each with `--json`.
- Open-source project files: rewritten README, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, this changelog, issue and pull request templates, FUNDING, and a CI workflow for the Python, SDK and desktop test suites.

### Fixed

- CI: the desktop job installs and builds `sdk/` before the desktop tests. The desktop bridge imports the SDK, and without the SDK's `yaml` dependency 12 bridge tests failed in a fresh checkout.

## [0.2.0] - 2026-11-29

First tagged release of Kitty, the game composer: a desktop app that sets up a retro game from one `gamecomposer.yml` manifest and runs it in a Linux sandbox through the local Kiri runtime. The SDK is published on npm as [`@kitty-game-composer/sdk`](https://www.npmjs.com/package/@kitty-game-composer/sdk) 0.2.0.

### Added

**Desktop app redesign**

- Pixel/voxel studio look across every view: Studio home with a Three.js voxel island, Worlds, Discover, Library, a three-stage Create flow, the manifest editor and Settings. Light and dark themes, with a choice of accents (lime, mint, blue, amber).
- The Kitty brand comes from one source logo (`desktop/assets/brand/kitty_logo.png`). App icons, the tray icon and in-app marks are generated from it.
- Colour contrast is measured in the real app: 0 axe colour-contrast violations in 4 themes × 4 accents. See `docs/CONTRAST-AUDIT.md`.
- Onboarding tour and EN/ES copy.

**Library and worlds**

- Add, edit and remove consoles, games (any file from your computer, hashed locally and never uploaded) and controllers in the Library, then pick them in Create to build a world.
- Worlds: one card per project, actions that follow each sandbox's state, confirmation before destructive actions, and live state read from Kiri.
- Settings shows the values Kitty actually uses (detected or yours), with Re-detect. "Controllers & input" sets a default controller per platform and has a live input test.

**Player**

- One shared player for every platform. The game fills the window, and the window is sized to an integer multiple of the console's native resolution.
- A hideable overlay with pause/reset, save slots, volume, fullscreen, screenshot, speed, the keymap, an on-screen pad and gamepad status.
- Phone controller: scan a QR code on the same local network.

**Catalog**

- Local SQLite catalog, URL sources and an N64 example (Tortimer, MIT homebrew).
- Registry expansion staged in `registry-staging/`: 13 consoles (EmulatorJS cores for NES, SNES, Game Boy, Game Boy Color, GBA, Atari 2600, Master System, Neo Geo Pocket, WonderSwan and Virtual Boy), 40 open-licensed homebrew games and 11 controllers. Each one passed a real Kiri session, and every game is pinned by URL and SHA-256. They are not on the public registry yet. See `docs/internal/REGISTRY-EXPANSION.md`.

**Landing page**

- `landing/` has real screenshots of the current app.

### Known limits

- Linux is the target host. macOS works as a development host with Kiri in its VM. Windows and SteamOS hosts are out of scope.
- Player links bind to 127.0.0.1. Kitty does not stream games over the internet.
- Kitty does not bundle or link commercial ROMs, BIOS files or firmware. You can load any game file from your own computer; the registry lists only games whose licence allows redistribution.
- There is no installer yet. To run from source, follow the README.

### Checks on this tag

Desktop tests 382/382, `npm run check` clean, SDK tests 18/18, Python tests 262 passed + 11 subtests, `git diff --check` clean.

[Unreleased]: https://github.com/EnzoVezzaro/game-composer/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/EnzoVezzaro/game-composer/releases/tag/v0.3.0
[0.2.1]: https://github.com/EnzoVezzaro/game-composer/releases/tag/v0.2.1
[0.2.0]: https://github.com/EnzoVezzaro/game-composer/releases/tag/v0.2.0
