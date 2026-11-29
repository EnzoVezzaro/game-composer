# Kitty docs

Start with the [README](../README.md) for what Kitty is. This page lists the rest.

## Use Kitty

| Doc | What it covers |
| --- | --- |
| [Install (Get Kitty)](INSTALL.md) | Desktop download, `pipx`, `npx`, the npm SDK, and building from source |
| [User guide](user-guide.md) | Writing a `gamecomposer.yml`, every `kitty` command, exit codes, troubleshooting |
| [CLI launcher on npm](../cli-npm/README.md) | `npx @kitty-game-composer/cli`, how it finds the Python CLI |
| [Desktop app](../desktop/README.md) | Studio, Discover, Library, Create, Worlds, Settings, Player; running it from source |
| [Templates](../templates/README.md) | The 10 starter manifests and how to run each |
| [Instances](instances.md) | Running several copies of one manifest; `kitty ls --json` records |
| [Platform matrix](PLATFORM-MATRIX.md) | Supported hosts (Linux target, macOS for development) and guests (Linux only) |
| [Controller verification matrix](CONTROLLER-MATRIX.md) | Which controller paths, engines and browsers are verified, and which are not |

## Build on Kitty

| Doc | What it covers |
| --- | --- |
| [Manifest spec](GAMECOMPOSER-SPEC.md) and [JSON Schema](../specs/game-compose.schema.json) | The `gamecomposer.yml` contract (`apiVersion: gamecomposer.dev/v0.2`) |
| [SDK](../sdk/README.md) | `@kitty-game-composer/sdk`: parsing, validation types, the lifecycle client |
| [Interfaces](../specs/interfaces-v0.1.md) | CLI, SDK, desktop and browser boundaries |
| [Registry](REGISTRY.md) | The public registry, its pin, entry shapes, and how to add a console, game or controller |
| [Catalog database](CATALOG-DATABASE.md) | The local SQLite library of consoles, games and controllers |
| [N64 URL sources](N64-URL-SOURCES.md) | The built-in gopher64 + Tortimer example |
| [Player UX contract](PLAYER-UX.md) | What the player window shows and accepts |
| [Declarative input (RFC)](DECLARATIVE-INPUT.md) | Proposed portable controller profiles; not implemented yet |

## How it works

| Doc | What it covers |
| --- | --- |
| [Architecture](architecture.md) | Runtime boundaries, the Kiri adapter, what runs where |
| [Kiri capabilities](KIRI-CAPABILITIES.md) | Research on Kiri Share, LAN exposure and USB for future features |
| [UX architecture](UX-ARCHITECTURE.md) | Desktop routes, IPC and state rules |
| [Contrast audit](CONTRAST-AUDIT.md) | Measured colour contrast for every theme and accent, and the player overlay |
| [Roadmap](roadmap.md) | Phases, gates and what is out of scope |

## Maintainers

| Doc | What it covers |
| --- | --- |
| [Contributing](../CONTRIBUTING.md) | Setup, test commands, building the CLI packages |
| [Linux packaging](LINUX-PACKAGING.md) | Reproducible AppImage and .deb builds, launch verification |
| [PyPI Trusted Publishing](PYPI-TRUSTED-PUBLISHING.md) | How `kitty-game-composer` is published |
| [Changelog](../CHANGELOG.md) | Release history |
| [Third-party notices](../THIRD_PARTY_NOTICES.md) | Bundled third-party files and their licences |
| [Development records](internal/README.md) | Handoffs, reviews and evidence written while Kitty was built |
