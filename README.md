<p align="center">
  <img src="docs/readme/hero.png" alt="Kitty, the game composer: a pixel tuxedo cat with lime headphones on a console, over voxel cubes and a row of grass blocks" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/EnzoVezzaro/game-composer/actions/workflows/tests.yml"><img src="https://github.com/EnzoVezzaro/game-composer/actions/workflows/tests.yml/badge.svg?branch=main" alt="tests workflow status" /></a>
  <a href="https://github.com/EnzoVezzaro/game-composer/releases/tag/v0.2.1"><img src="https://img.shields.io/github/v/release/EnzoVezzaro/game-composer?style=flat-square&label=release&color=b6f03c&labelColor=100b18" alt="Latest release" /></a>
  <a href="https://pypi.org/project/kitty-game-composer/"><img src="https://img.shields.io/pypi/v/kitty-game-composer?style=flat-square&label=PyPI&color=57b8ff&labelColor=100b18" alt="PyPI version of kitty-game-composer" /></a>
  <a href="https://www.npmjs.com/package/@kitty-game-composer/cli"><img src="https://img.shields.io/npm/v/@kitty-game-composer/cli?style=flat-square&label=npm%20cli&color=57b8ff&labelColor=100b18" alt="npm version of @kitty-game-composer/cli" /></a>
  <a href="https://www.npmjs.com/package/@kitty-game-composer/sdk"><img src="https://img.shields.io/npm/v/@kitty-game-composer/sdk?style=flat-square&label=npm%20sdk&color=57b8ff&labelColor=100b18" alt="npm version of @kitty-game-composer/sdk" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-a77bff?style=flat-square&labelColor=100b18" alt="MIT license" /></a>
</p>

<p align="center">
  <img src="docs/readme/strip.svg" alt="Terminal line: kitty up, then manifest ok, sha-256 ok, kiri sandbox up, player on 127.0.0.1" width="100%" />
</p>

**Kitty is an open-source desktop game composer for retro homebrew.** You describe a game session in one `gamecomposer.yml` file (emulator, game, controls, resources, saves). Kitty checks every file against its SHA-256, runs the session in a Linux sandbox on your own machine through the [Kiri](https://runkiri.com) runtime, and opens it in its own player window.

- **One file per session.** The desktop app, the `kitty` CLI and the TypeScript SDK all read and write the same manifest.
- **Pinned and checked.** Every download is pinned by URL and SHA-256. A mismatch stops the launch.
- **Local only.** The player listens on `127.0.0.1`. Nothing is streamed over the internet, and your game files are hashed locally, never uploaded.
- **No commercial ROMs.** Kitty does not bundle or link commercial ROMs, BIOS files or firmware. You can load any game file from your own computer, and the [registry](https://github.com/EnzoVezzaro/game-composer-registry) lists only games whose licence allows redistribution.

<p align="center">
  <a href="#feature-tour">Feature tour</a> ·
  <a href="#install">Install</a> ·
  <a href="#quickstart">Quickstart</a> ·
  <a href="#cli-reference">CLI</a> ·
  <a href="#sdk">SDK</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#consoles-and-the-registry">Consoles</a> ·
  <a href="#limits">Limits</a> ·
  <a href="#contributing">Contributing</a>
</p>

---

## Feature tour

The screenshots are captures of the v0.2 desktop app on macOS, light theme with the lime accent.

<p align="center">
  <img src="landing/assets/screenshots/studio-home-1600.webp" alt="Kitty Studio home: a voxel island, Open file button, runtime and registry status chips, and quick-start cards for Create, Discover and Worlds" width="100%" />
  <br /><sub><b>Studio.</b> Home base. Runtime and registry status, open projects, and a Three.js voxel island that stays still under reduced motion.</sub>
</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="landing/assets/screenshots/discover-1600.webp" alt="Discover view listing registry templates, consoles, games and controllers" />
      <br /><sub><b>Discover.</b> Browse the registry: templates, consoles, games and controllers, each with its licence and size before anything downloads.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="landing/assets/screenshots/library-consoles-1600.webp" alt="Library view with the Consoles tab open" />
      <br /><sub><b>Library.</b> Your consoles, games and controllers. Games can be any file from your disk; Kitty hashes it locally and never uploads it.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="landing/assets/screenshots/create-select-1600.webp" alt="Create flow, select stage: choosing a console, game and controller" />
      <br /><sub><b>Create.</b> Three stages: pick a console, game and controller, configure, then review the generated manifest before launch.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="landing/assets/screenshots/create-review-1600.webp" alt="Create flow, review stage showing the generated gamecomposer.yml" />
      <br /><sub><b>Review.</b> The exact <code>gamecomposer.yml</code> that will run, validated by the Python core. Nothing starts until you press Create.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="landing/assets/screenshots/worlds-1600.webp" alt="Worlds view with one card per project and live sandbox state" />
      <br /><sub><b>Worlds.</b> One card per project. Actions follow each sandbox's live state from Kiri, and destructive ones ask first.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="landing/assets/screenshots/settings-runtime-1600.webp" alt="Settings, runtime section showing detected Python and Kiri values" />
      <br /><sub><b>Settings.</b> Shows the values Kitty actually uses, detected or yours, with Re-detect. Controllers get a live input test.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="landing/assets/screenshots/player-overlay-shown-1600.webp" alt="Kitty player with the overlay open: pause, save slots, volume, speed, keymap and on-screen pad" />
      <br /><sub><b>Player, overlay on.</b> Pause and reset, save slots, volume, fullscreen, screenshot, speed, keymap, on-screen pad and gamepad status.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="landing/assets/screenshots/player-overlay-hidden-1600.webp" alt="Kitty player with the overlay hidden, the game filling the window" />
      <br /><sub><b>Player, overlay off.</b> Press <kbd>H</kbd>. The game fills a window sized to a whole multiple of the console's native resolution.</sub>
    </td>
  </tr>
</table>

Also in the app: light and dark themes with four accents (0 axe colour-contrast violations across all 16 combinations, see [the contrast audit](docs/CONTRAST-AUDIT.md)), English and Spanish copy, an onboarding tour, and a phone controller you pair by QR code on the same local network.

## Install

| Channel | Install | Notes |
| --- | --- | --- |
| Desktop, macOS (Apple Silicon) | [Kitty-0.2.1-arm64.dmg](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.1/Kitty-0.2.1-arm64.dmg) | Ad-hoc signed, not notarized: allow the first launch in System Settings > Privacy & Security ([details](docs/INSTALL.md#desktop-app)) |
| Desktop, Linux (x86_64, arm64) | AppImage or `.deb`, built with [docs/LINUX-PACKAGING.md](docs/LINUX-PACKAGING.md) | Reproducible from `main`; not attached to a release yet |
| CLI, Python | `pipx install kitty-game-composer` | [PyPI](https://pypi.org/project/kitty-game-composer/), Python 3.10+ |
| CLI, npm launcher | `npx @kitty-game-composer/cli --help` | [npm](https://www.npmjs.com/package/@kitty-game-composer/cli). Finds and runs the Python CLI; it does not install Python |
| SDK, TypeScript | `npm install @kitty-game-composer/sdk` | [npm](https://www.npmjs.com/package/@kitty-game-composer/sdk), Node.js 18+, ES modules |

Every channel, with from-source steps, is in [docs/INSTALL.md](docs/INSTALL.md). Release notes are in the [changelog](CHANGELOG.md) and on the [releases page](https://github.com/EnzoVezzaro/game-composer/releases).

### Requirements

- **Host:** Linux is the target host. macOS (Apple Silicon) is the development host, where Kiri runs its own Linux VM; that is where sessions have been verified so far. Windows and SteamOS hosts are out of scope for now.
- **Python 3.10+** with `PyYAML` and `jsonschema` (pip installs them). The desktop app uses this Python too.
- **Kiri CLI** installed, started, and on `PATH` as `kiri`. Validating a manifest (`kitty config`) does not need Kiri; launching does.
- **Node.js 18+** only to build the desktop app or use the SDK.

## Quickstart

```sh
pipx install kitty-game-composer
git clone https://github.com/EnzoVezzaro/game-composer.git && cd game-composer

kitty config                                   # validate ./gamecomposer.yml, print normalized JSON
kitty up                                       # check digests, build the guest on Kiri, open the player
kitty ps && kitty logs nes                     # state and logs of the "nes" service
kitty down                                     # remove the containers, keep saves
```

The root [`gamecomposer.yml`](gamecomposer.yml) runs *8-Bit Table Tennis*, an MIT-licensed NES homebrew. Try the [ten templates](templates/README.md) next, for example `kitty --file templates/06-snes-url-homebrew/gamecomposer.yml up`.

### From source (CLI and desktop app)

```sh
git clone https://github.com/EnzoVezzaro/game-composer.git
cd game-composer

python3 -m venv .venv
.venv/bin/python -m pip install -e .            # Python core + the kitty command

npm --prefix sdk ci && npm --prefix sdk run build
npm --prefix desktop ci
npm --prefix desktop start                      # the desktop app
```

The desktop app finds Python on its own: `GAMECOMPOSER_PYTHON`, then the repo `.venv`, then `python3` on `PATH`. After `source .venv/bin/activate`, `kitty` is on your `PATH`.

## CLI reference

| Command | What it does |
| --- | --- |
| `kitty config [SERVICE ...]` | Validate the manifest against the JSON Schema and print it normalized. Starts nothing, downloads nothing. |
| `kitty up [SERVICE ...]` | Verify or download assets, build the guest image on Kiri, start the services in dependency order, open the player. `--no-open` only prints the URL. |
| `kitty ps` / `kitty status` | Observed state and player URL per service. |
| `kitty logs SERVICE` | The service's Kiri logs. |
| `kitty stop` / `kitty down` | Stop the services, or stop and remove their containers. Saves are kept. |
| `kitty --new up`, `kitty -i ID <command>` | Start another independent instance of the same manifest, or act on one. |
| `kitty ls [--json]` | Every Kiri-managed instance on this host. |
| `kitty registry ls\|search\|show\|platforms\|refresh` | Browse the public registry, for example `kitty registry ls --platform gba`. `--json` for scripts. |
| `kitty --version` | The installed version. |

`--file PATH` (`-f`) picks a manifest other than `./gamecomposer.yml`. Exit codes: `0` ok, `1` runtime error, `2` bad input or manifest. `gamecompose` and `game-compose` still work as aliases. Full reference: [docs/user-guide.md](docs/user-guide.md).

## SDK

The TypeScript contract for manifests and lifecycle calls is [`@kitty-game-composer/sdk`](https://www.npmjs.com/package/@kitty-game-composer/sdk) (MIT, Node.js 18+, ES modules). It is transport-agnostic: you bring the adapter that runs the CLI, an API or your own runtime.

```js
import { readFile } from 'node:fs/promises';
import { parseConfig, createGameComposerClient } from '@kitty-game-composer/sdk';

const config = parseConfig(await readFile('gamecomposer.yml', 'utf8'), { sourceName: 'gamecomposer.yml' });

const client = createGameComposerClient({
  async invoke({ operation, projectDirectory, configPath, signal }) {
    return runtime.invoke({ operation, projectDirectory, configPath, signal }); // your adapter
  },
});

await client.up({ projectDirectory: process.cwd(), services: ['nes'], instance: '1' });
```

Details in [sdk/README.md](sdk/README.md).

## How it works

<p align="center">
  <img src="docs/readme/pipeline.svg" alt="Pipeline: gamecomposer.yml, then the Python validator (JSON Schema, paths, SHA-256 per asset), then the Kiri runtime (Linux sandbox, no Docker daemon), then the Kitty player on 127.0.0.1" width="100%" />
</p>

1. **Manifest.** One `gamecomposer.yml` (`apiVersion: gamecomposer.dev/v0.2`), written by hand, by the desktop app's Create flow, or by the SDK.
2. **Validation.** The Python core checks it against [the JSON Schema](specs/game-compose.schema.json), resolves paths inside the project, and downloads each URL source to a content-addressed cache. A digest mismatch stops the launch.
3. **Kiri.** Kitty calls the Kiri CLI with an argument vector (never a shell string, never `docker`). Kiri builds and runs the Linux guest. Assets mount read-only, and only declared save folders are writable.
4. **Player.** The guest serves its player on loopback and Kitty opens it in a native window. Keyboard, gamepads and a paired phone feed the same input stream.

A manifest, trimmed:

```yaml
apiVersion: gamecomposer.dev/v0.2
services:
  nes:
    environment:
      os: linux
      build: ./examples/nes/image
    emulator:
      source:
        url: https://unpkg.com/jsnes@2.1.0/dist/jsnes.min.js
        sha256: 84946f0dae4bcf3b2dfebe84ad3bfeb1dbcb413bd9b1a69e1f45910a95fd7b41
    game:
      title: 8-Bit Table Tennis
      platform: nes
      source:
        url: https://github.com/mike42/8bit-table-tennis/releases/download/v1.0/table_tennis_v1.0.nes
        sha256: 05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3
```

The full file is [gamecomposer.yml](gamecomposer.yml); the format is specified in [docs/GAMECOMPOSER-SPEC.md](docs/GAMECOMPOSER-SPEC.md) and the design in [docs/architecture.md](docs/architecture.md).

## Consoles and the registry

Consoles, games, controllers and templates come from the public registry, [**game-composer-registry**](https://github.com/EnzoVezzaro/game-composer-registry), a separate repo with its own CI. Kitty reads it from a pinned commit (tag `2026.12.05`) and checks the index and every download against its SHA-256. To add an entry, open an issue or pull request there; see [docs/REGISTRY.md](docs/REGISTRY.md).

**Registry `2026.12.05`:** 20 consoles, 46 games, 20 controllers, 10 templates.

| Platform | Emulator (core) | Homebrew games |
| --- | --- | --- |
| NES | JSNES 2.1.0, EmulatorJS fceumm and nestopia | 13 |
| SNES | EmulatorJS snes9x | 2 |
| Game Boy | EmulatorJS gambatte and mGBA | 10 |
| Game Boy Color | EmulatorJS gambatte and mGBA | 3 |
| Game Boy Advance | EmulatorJS mGBA | 6 |
| Atari 2600 | EmulatorJS Stella | 3 |
| Master System | EmulatorJS SMS Plus and PicoDrive | 4 |
| Mega Drive / Genesis | EmulatorJS Genesis Plus GX and PicoDrive | 3 |
| Atari Lynx | EmulatorJS Handy | 1 |
| Atari 5200 | EmulatorJS a5200 | 1 |
| Neo Geo Pocket, WonderSwan, Virtual Boy | EmulatorJS Mednafen and Beetle VB | bring your own |

Controllers: a pad per platform (including a Mega Drive 6-button pad, a Lynx pad and a 5200 controller), Xbox-style, PlayStation-style, 8BitDo-style and Switch Pro-style gamepads, an 8-button arcade stick, a phone pad paired by QR, and the keyboard.

**Built in:** N64 through gopher64 1.2.4 (GPL-3.0) with *Tortimer* (MIT homebrew). Its image lives in [examples/n64](examples/n64), so the app adds it to the catalog itself. See [docs/N64-URL-SOURCES.md](docs/N64-URL-SOURCES.md).

Only BIOS-free cores are eligible. Kitty has no legal BIOS distribution path, so consoles that need one are out.

## Limits

Kitty is alpha software. What it does not do yet, stated plainly:

- **Linux host sessions are not verified.** Sessions have been recorded on the macOS development host. The Linux packages are built and launch in a Linux VM, but no full game session has been recorded on a Linux host ([platform matrix](docs/PLATFORM-MATRIX.md)).
- **Linux packages are not on a release yet.** Build them with [docs/LINUX-PACKAGING.md](docs/LINUX-PACKAGING.md).
- **The macOS build is not notarized**, so Gatekeeper asks before the first launch.
- **Linux guests only.** Windows, macOS and SteamOS guests are recognized by the schema and rejected before launch.
- **Loopback only.** There is no remote streaming; the player is on `127.0.0.1` and a phone controller pairs over the local network.
- **Controller coverage is partial.** The [controller matrix](docs/CONTROLLER-MATRIX.md) lists exactly which engine, browser and device paths are verified.
- **No BIOS-dependent consoles**, and no commercial games in the registry.

## Roadmap

- [x] Manifest schema, Python validation, SHA-256 checked URL sources
- [x] Kiri lifecycle: `config`, `up`, `ps`, `logs`, `stop`, `down`, multiple instances
- [x] Desktop app: Studio, Discover, Library, Create, Worlds, Settings, shared player
- [x] CLI on PyPI and npm, SDK on npm
- [x] Public registry in its own repo
- [x] Reproducible Linux AppImage and `.deb` builds
- [ ] Linux packages attached to a release, and a recorded Linux-host session
- [ ] Wider controller verification per browser and device
- [ ] Remote streaming (not started)

The longer plan, with its gates, is in [docs/roadmap.md](docs/roadmap.md).

## Documentation

The full index is [docs/README.md](docs/README.md). The most used pages:

| Doc | What it covers |
| --- | --- |
| [Install](docs/INSTALL.md) | Every download and install channel, and building from source |
| [User guide](docs/user-guide.md) | Manifests, every `kitty` command, troubleshooting |
| [Architecture](docs/architecture.md) | Runtime boundaries and the Kiri adapter |
| [Manifest spec](docs/GAMECOMPOSER-SPEC.md) · [schema](specs/game-compose.schema.json) | The `gamecomposer.yml` contract |
| [Registry](docs/REGISTRY.md) | Registry format, pinning, contributing entries |
| [SDK](sdk/README.md) · [CLI launcher](cli-npm/README.md) · [Desktop app](desktop/README.md) | Package notes |
| [Controller matrix](docs/CONTROLLER-MATRIX.md) · [Contrast audit](docs/CONTRAST-AUDIT.md) · [Kiri capabilities](docs/KIRI-CAPABILITIES.md) | What is verified, measured and researched |

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup (build `sdk/` before the desktop tests), the test commands for each package, and commit style. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

The one hard rule: **only contribute content you may redistribute.** Pull requests that add, link or describe how to get commercial ROMs, BIOS files or firmware will be closed. Games, consoles and controllers go to the [registry repo](https://github.com/EnzoVezzaro/game-composer-registry).

## Security

Please report vulnerabilities privately through the repository's **Security** tab (Report a vulnerability), not in a public issue. Scope and response times are in [SECURITY.md](SECURITY.md).

## Support

If Kitty is useful to you, you can support its development on [Ko-fi](https://ko-fi.com/enzojuniorvezzaro) or through [GitHub Sponsors](https://github.com/sponsors/EnzoVezzaro). Questions and bugs go to [issues](https://github.com/EnzoVezzaro/game-composer/issues).

### Company sponsorship

Want your company’s name or logo in this README? See the [monthly README sponsorship tier](https://github.com/sponsors/EnzoVezzaro).

## Credits

Kitty runs its sandboxes on [Kiri](https://runkiri.com) and builds on open projects: [JSNES](https://github.com/bfirsh/jsnes), [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) and its libretro cores, [gopher64](https://github.com/gopher64/gopher64), [three.js](https://threejs.org), [Electron](https://www.electronjs.org), and the homebrew authors whose games make the examples playable, including Michael Billington (*8-Bit Table Tennis*), the OpenSNES and PVSnesLib contributors (*Kit's Rooftop Run*) and celerizer (*Tortimer*). Every bundled third-party file and its licence is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE) © 2026 Enzo Vezzaro. Emulators, games, fonts and other third-party material keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the [registry's licenses folder](https://github.com/EnzoVezzaro/game-composer-registry/tree/main/licenses).

<p align="center"><img src="desktop/assets/brand/logo/kitty-head.png" alt="" width="48" /></p>
