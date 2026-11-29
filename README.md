<p align="center">
  <img src="docs/readme/hero.png" alt="Kitty, the game composer: a pixel tuxedo cat with lime headphones on a console, over voxel cubes and a row of grass blocks" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/EnzoVezzaro/game-composer/releases/tag/v0.2.0"><img src="https://img.shields.io/badge/release-v0.2.0-b6f03c?style=flat-square&labelColor=100b18" alt="Release v0.2.0" /></a>
  <a href="https://www.npmjs.com/package/@kitty-game-composer/sdk"><img src="https://img.shields.io/npm/v/@kitty-game-composer/sdk?style=flat-square&label=npm%20sdk&color=57b8ff&labelColor=100b18" alt="npm version of @kitty-game-composer/sdk" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-a77bff?style=flat-square&labelColor=100b18" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/host-Linux-43e0c2?style=flat-square&labelColor=100b18" alt="Target host: Linux" />
  <img src="https://img.shields.io/badge/dev-macOS-43e0c2?style=flat-square&labelColor=100b18" alt="Development host: macOS" />
  <img src="https://img.shields.io/badge/games-bring%20your%20own-43e0c2?style=flat-square&labelColor=100b18" alt="Bring your own games" />
</p>

<p align="center">
  <img src="docs/readme/strip.svg" alt="Terminal line: kitty up, then manifest ok, sha-256 ok, kiri sandbox up, player on 127.0.0.1" width="100%" />
</p>

**Kitty is a desktop game composer.** You describe a retro game session in one `gamecomposer.yml` (emulator, game, controls, resources, saves) and Kitty runs it in a Linux sandbox through the local [Kiri](docs/architecture.md) runtime, then opens it in its own player window.

Every asset is pinned by URL and SHA-256, and the player listens on `127.0.0.1` only. Kitty does not bundle or link commercial ROMs, BIOS files or firmware; you can load any game file from your own computer. The registry lists only games whose licence allows redistribution.

<p align="center">
  <a href="#-get-kitty">Get Kitty</a> ·
  <a href="#-feature-tour">Feature tour</a> ·
  <a href="#-quickstart">Quickstart</a> ·
  <a href="#-sdk">SDK</a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-consoles">Consoles</a> ·
  <a href="#-roadmap">Roadmap</a> ·
  <a href="#-contributing">Contributing</a>
</p>

---

## 🎮 Feature tour

All screenshots are captures of the v0.2.0 desktop app on macOS, light theme with the lime accent.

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

Also in v0.2.0: light and dark themes with four accents (0 axe colour-contrast violations across all 16 combinations, see [the audit](docs/CONTRAST-AUDIT.md)), EN/ES copy, an onboarding tour, and a phone controller you pair by QR code on the same local network.

## ⬇️ Get Kitty

| Channel | Install / download | Status |
| --- | --- | --- |
| Desktop — macOS arm64 | [Kitty-0.2.0-arm64.dmg](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/Kitty-0.2.0-arm64.dmg) | available on v0.2.0 |
| Desktop — Linux x86_64 | [Kitty-0.2.0-x86_64.AppImage](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/Kitty-0.2.0-x86_64.AppImage) | coming with v0.2.0 assets |
| Desktop — Linux amd64 | [kitty_0.2.0_amd64.deb](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/kitty_0.2.0_amd64.deb) | coming with v0.2.0 assets |
| Desktop — Linux arm64 | [Kitty-0.2.0-arm64.AppImage](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/Kitty-0.2.0-arm64.AppImage) | coming with v0.2.0 assets |
| Desktop — Linux arm64 (.deb) | [kitty_0.2.0_arm64.deb](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/kitty_0.2.0_arm64.deb) | coming with v0.2.0 assets |
| CLI — Python | `pipx install kitty-game-composer` ([PyPI](https://pypi.org/project/kitty-game-composer/)) | not published yet (404 today) |
| CLI — npm launcher | `npx @kitty-game-composer/cli --help` | not published yet (404 today) |
| SDK — TypeScript | [`@kitty-game-composer/sdk`](https://www.npmjs.com/package/@kitty-game-composer/sdk) on npm | published |

The [registry](https://github.com/EnzoVezzaro/game-composer-registry) is its own repo for templates, consoles, games and controllers; open an issue or pull request there to contribute, as described in [docs/REGISTRY.md](docs/REGISTRY.md). Full detail, including the from-source steps, is in [docs/INSTALL.md](docs/INSTALL.md).

[Releases](https://github.com/EnzoVezzaro/game-composer/releases) · [Changelog](CHANGELOG.md) · [Issues](https://github.com/EnzoVezzaro/game-composer/issues)

## ⚡ Quickstart

**You need:** a Linux host (or macOS as a dev host, with Kiri in its VM), Python 3.10+, and the [Kiri](docs/architecture.md) CLI running and on `PATH` as `kiri`. The desktop app also needs Node.js 18+.

### CLI

Install the `kitty` command from [Get Kitty](#-get-kitty) above or from source below. The npm launcher only finds and runs the Python CLI; it does not install Python or the CLI for you. If it cannot find `kitty-game-composer`, it prints the `pipx` command and exits. Details in [cli-npm/README.md](cli-npm/README.md).

```sh
kitty config                                   # validate gamecomposer.yml, print normalized JSON
kitty up                                       # check digests, build the guest on Kiri, open the player
kitty --file examples/snes/gamecomposer.yml up # the SNES homebrew example
kitty ps && kitty logs nes
kitty down                                     # remove containers, keep saves
```

`gamecompose` and `game-compose` still work as aliases for `kitty`.

### From source (CLI and desktop app)

The desktop builds are listed in [Get Kitty](#-get-kitty); the macOS arm64 build is available on v0.2.0, and until the Linux assets land you can run from source:

```sh
git clone https://github.com/EnzoVezzaro/game-composer.git
cd game-composer

# Python core + CLI
python3 -m venv .venv
.venv/bin/python -m pip install -e .

# Desktop app
npm --prefix sdk ci && npm --prefix sdk run build
npm --prefix desktop ci
npm --prefix desktop start
```

The desktop app finds Python on its own: `GAMECOMPOSER_PYTHON`, then the repo `.venv`, then `python3` on `PATH`. After `source .venv/bin/activate`, the `kitty` command above is on your `PATH`.

`up --new` starts a second copy of the same manifest and `-i ID` addresses it. `ls --json` lists every Kiri-managed instance. Exit codes: `0` ok, `1` runtime error, `2` bad input or manifest. Full CLI reference: [docs/user-guide.md](docs/user-guide.md).

## 📦 SDK

The TypeScript contract for manifests and lifecycle calls is on npm as [`@kitty-game-composer/sdk`](https://www.npmjs.com/package/@kitty-game-composer/sdk) (MIT, Node.js 18+, ES modules).

```sh
npm install @kitty-game-composer/sdk
```

```js
import { parseConfig, createGameComposerClient } from '@kitty-game-composer/sdk';

const source = await (await import('node:fs/promises')).readFile('gamecomposer.yml', 'utf8');
const config = parseConfig(source, { sourceName: 'gamecomposer.yml' });

const client = createGameComposerClient({
  async invoke({ operation, projectDirectory, configPath, signal }) {
    // Delegate to your CLI, API, or runtime adapter.
    return runtime.invoke({ operation, projectDirectory, configPath, signal });
  },
});

await client.up({ projectDirectory: process.cwd(), services: ['nes'], instance: '1' });
```

The SDK is transport-agnostic: you bring the adapter. Details in [sdk/README.md](sdk/README.md).

## 🧩 How it works

<p align="center">
  <img src="docs/readme/pipeline.svg" alt="Pipeline: gamecomposer.yml, then the Python validator (JSON Schema, paths, SHA-256 per asset), then the Kiri runtime (Linux sandbox, no Docker daemon), then the Kitty player on 127.0.0.1" width="100%" />
</p>

1. **Manifest.** The desktop app, the CLI and the SDK all work from one `gamecomposer.yml` (`apiVersion: gamecomposer.dev/v0.2`).
2. **Validation.** The Python core checks it against [the JSON Schema](specs/game-compose.schema.json), resolves paths inside the project, and downloads each URL source to a content-addressed cache. A digest mismatch stops the launch.
3. **Kiri.** Kitty calls the Kiri CLI with an argument vector (never a shell string, never `docker`). Kiri builds and runs the Linux guest; assets mount read-only and only declared save folders are writable.
4. **Player.** The guest serves its player on loopback and Kitty opens it in a native window. Nothing is streamed over the internet.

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

The full file is [gamecomposer.yml](gamecomposer.yml); the format is specified in [docs/GAMECOMPOSER-SPEC.md](docs/GAMECOMPOSER-SPEC.md).

## 🕹️ Consoles

Consoles, games and controllers come from the public registry, a separate repo with its own releases and CI: [`game-composer-registry`](https://github.com/EnzoVezzaro/game-composer-registry). Kitty reads it from a pinned commit and checks every download against its SHA-256. To add a console, game or controller, open a pull request there. See [docs/REGISTRY.md](docs/REGISTRY.md).

**Public registry** (10 templates, 15 consoles, 38 games, 14 controllers):

| Platform | Emulator (core) | Homebrew games |
| --- | --- | --- |
| NES | JSNES 2.1.0, EmulatorJS fceumm and nestopia | 13 |
| SNES | EmulatorJS snes9x | 2 |
| Game Boy | EmulatorJS gambatte and mGBA | 10 |
| Game Boy Color | EmulatorJS gambatte and mGBA | 3 |
| Game Boy Advance | EmulatorJS mGBA | 6 |
| Atari 2600 | EmulatorJS Stella | 3 |
| Master System | EmulatorJS SMS Plus | 1 |
| Neo Geo Pocket, WonderSwan, Virtual Boy | EmulatorJS Mednafen and Beetle VB | bring your own |

Controllers: a pad per platform, Xbox-style and PlayStation-style gamepads, a phone pad paired by QR, and the keyboard. Browse it from the terminal with `kitty registry ls --platform gba`.

**Built in:** N64 through gopher64 1.2.4 (GPL-3.0) with *Tortimer* (MIT homebrew). Its image lives in [examples/n64](examples/n64), so the app adds it to the catalog itself instead of reading it from the registry.

Only BIOS-free cores are eligible. Kitty has no legal BIOS distribution path, so consoles that need one are out.

## 🗺️ Roadmap

- [x] Manifest schema, Python validation, SHA-256 checked URL sources
- [x] Kiri lifecycle: `config`, `up`, `ps`, `logs`, `stop`, `down`, multiple instances
- [x] Desktop app: Studio, Discover, Library, Create, Worlds, Settings, shared player
- [x] SDK on npm
- [x] Public registry in its own repo: EmulatorJS consoles, homebrew games and controllers per platform
- [ ] Installer / packaged builds for Linux
- [ ] Wider controller verification per browser and device
- [ ] Remote streaming (not started; today the player is loopback only)

Windows and SteamOS hosts are out of scope for now. The longer plan, with its gates, is in [docs/roadmap.md](docs/roadmap.md).

## 📚 Docs

| Doc | What it covers |
| --- | --- |
| [Get Kitty / install](docs/INSTALL.md) | Desktop downloads, CLI, SDK, registry and project links |
| [User guide](docs/user-guide.md) | Setup, manifests, lifecycle, troubleshooting |
| [Architecture](docs/architecture.md) | Runtime boundaries and Kiri support |
| [Manifest spec](docs/GAMECOMPOSER-SPEC.md) · [schema](specs/game-compose.schema.json) | The `gamecomposer.yml` contract |
| [Interfaces](specs/interfaces-v0.1.md) | CLI, SDK, desktop and browser boundaries |
| [Registry](docs/REGISTRY.md) | Registry format, library, sandbox creation |
| [Instances](docs/instances.md) | Instance identity and `ls --json` records |
| [Templates](templates/README.md) | The 10 starter manifests |
| [Controller verification matrix](docs/CONTROLLER-MATRIX.md) | Exactly which controller paths, engines and browsers are verified, and what is not |
| [Desktop app](desktop/README.md) · [SDK](sdk/README.md) | Package-level notes |
| [Changelog](CHANGELOG.md) | Release history |

## 🛠️ Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, the three test suites and commit style, and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Found a vulnerability? Report it privately as described in [SECURITY.md](SECURITY.md).

The one hard rule: **only contribute content you may redistribute.** Kitty does not bundle or link commercial ROMs, BIOS files or firmware; you can load any game file from your own computer, and the registry lists only games whose licence allows redistribution. Pull requests that add, link or describe how to get commercial ROMs, BIOS files or firmware will be closed.

## 💚 Support

If Kitty is useful to you, you can support its development on [Ko-fi](https://ko-fi.com/enzojuniorvezzaro) or through [GitHub Sponsors](https://github.com/sponsors/EnzoVezzaro).

## License

[MIT](LICENSE) © 2026 Enzo Vezzaro. Emulators, games and other third-party assets keep their own licences; notices sit next to each example and in the [registry's licenses folder](https://github.com/EnzoVezzaro/game-composer-registry/tree/main/licenses).

<p align="center"><img src="desktop/assets/brand/logo/kitty-head.png" alt="" width="48" /></p>
