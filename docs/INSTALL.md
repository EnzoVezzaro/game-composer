# Get Kitty

Kitty is open source under MIT. You can run it as a desktop app, drive it from the `kitty` command line, or use the TypeScript SDK. From-source setup is at the end of this page.

## Desktop app

The v0.2.0 builds are distributed as GitHub release assets:

| Platform | Download | Status |
| --- | --- | --- |
| macOS, Apple Silicon | [Kitty-0.2.0-arm64.dmg](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/Kitty-0.2.0-arm64.dmg) | available on v0.2.0 |
| Linux, x86_64 | [Kitty-0.2.0-x86_64.AppImage](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/Kitty-0.2.0-x86_64.AppImage) | coming with v0.2.0 assets |
| Linux, amd64 | [kitty_0.2.0_amd64.deb](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/kitty_0.2.0_amd64.deb) | coming with v0.2.0 assets |
| Linux, arm64 | [Kitty-0.2.0-arm64.AppImage](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/Kitty-0.2.0-arm64.AppImage) | coming with v0.2.0 assets |
| Linux, arm64 (.deb) | [kitty_0.2.0_arm64.deb](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/kitty_0.2.0_arm64.deb) | coming with v0.2.0 assets |

<!-- CEO note (2026-11-29): the macOS arm64 .dmg IS attached to v0.2.0 and verified. The four Linux assets are built and verified but not uploaded yet. `gh release view v0.2.0 -R EnzoVezzaro/game-composer --json assets` lists only the .dmg. When the Linux assets land, flip their statuses from "coming with v0.2.0 assets" to live downloads and remove this note. -->

The macOS arm64 build is attached to v0.2.0 and was verified to install and launch. The Linux builds are built and verified in a Kiri Linux VM but not attached yet; until they land, run the desktop app from source below.
For the Linux packages, Python 3.10+ with `PyYAML` and `jsonschema`, and the [Kiri](architecture.md) CLI on `PATH`, are still required on the host. Run an AppImage directly; install a `.deb` with the package manager:

```sh
chmod +x Kitty-0.2.0-x86_64.AppImage && ./Kitty-0.2.0-x86_64.AppImage
sudo apt install ./kitty_0.2.0_amd64.deb
```

The reproducible build and launch-verification path is in [LINUX-PACKAGING.md](LINUX-PACKAGING.md).

## CLI — `kitty`

The Python distribution is [`kitty-game-composer`](https://pypi.org/project/kitty-game-composer/) (not published on PyPI today — the project returns 404). Install it with pipx:

```sh
pipx install kitty-game-composer      # PyPI; not published yet
```

There is also a thin npm launcher (not published on npm today — the package returns 404):

```sh
npx @kitty-game-composer/cli --help   # npm; not published yet
```

The npm launcher finds the Python CLI; it does not install Python. See [cli-npm/README.md](../cli-npm/README.md). Until either channel is published, use the from-source steps below. Once installed:

```sh
kitty config                   # validate gamecomposer.yml, print normalized JSON
kitty up                       # check digests, build the guest on Kiri, open the player
kitty ps && kitty logs nes
kitty down                     # remove containers, keep saves
```

Full reference: [user-guide.md](user-guide.md).

## SDK — `@kitty-game-composer/sdk`

The TypeScript contract is published on npm as [@kitty-game-composer/sdk](https://www.npmjs.com/package/@kitty-game-composer/sdk) (MIT, Node.js 18+):

```sh
npm install @kitty-game-composer/sdk
```

See [sdk/README.md](../sdk/README.md).

## Registry

Templates, consoles, games and controllers live in their own repo, [EnzoVezzaro/game-composer-registry](https://github.com/EnzoVezzaro/game-composer-registry). To contribute a game, console or controller, open an issue or pull request there; the format and the evidence bar are in [REGISTRY.md](REGISTRY.md), and the local staging area is [registry-staging/](../registry-staging). The registry lists only games whose licence allows redistribution.

## Project links

[Releases](https://github.com/EnzoVezzaro/game-composer/releases) · [Changelog](../CHANGELOG.md) · [Issues](https://github.com/EnzoVezzaro/game-composer/issues) · [User guide](user-guide.md) · [Architecture](architecture.md)

Kitty does not bundle or link commercial ROMs, BIOS files or firmware. You can load any game file from your own computer.

## From source

You need a Linux host (or macOS as a development host with Kiri in its VM), Python 3.10+, and the [Kiri](architecture.md) CLI on `PATH` as `kiri`. The desktop app also needs Node.js 18+.

```sh
git clone https://github.com/EnzoVezzaro/game-composer.git
cd game-composer

python3 -m venv .venv
.venv/bin/python -m pip install -e .

npm --prefix sdk ci && npm --prefix sdk run build
npm --prefix desktop ci
npm --prefix desktop start
```

After `source .venv/bin/activate`, the `kitty` command is on your `PATH`. The desktop app finds Python on its own: `GAMECOMPOSER_PYTHON`, then the repository `.venv`, then `python3` on `PATH`. See [desktop/README.md](../desktop/README.md) for the app and [CONTRIBUTING.md](../CONTRIBUTING.md) for development setup.
