# Get Kitty

Kitty is open source under MIT. You can run it as a desktop app, drive it from the `kitty` command line, or use the TypeScript SDK. From-source setup is at the end of this page.

## Desktop app

The v0.2.1 build is distributed as a GitHub release asset:

| Platform | Download | Status |
| --- | --- | --- |
| macOS, Apple Silicon | [Kitty-0.2.1-arm64.dmg](https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.1/Kitty-0.2.1-arm64.dmg) | available on v0.2.1 |
| Linux, x86_64 and arm64 | build from source ([LINUX-PACKAGING.md](LINUX-PACKAGING.md)) | AppImage and .deb builds are reproducible from `main` and verified in a Linux VM; not attached to a release yet |

The macOS arm64 build is attached to v0.2.1 and was verified to install and launch. It is ad-hoc signed and not notarized (`desktop/package.json`: `identity: "-"`, `notarize: false`), so Gatekeeper blocks the first launch. Allow it under System Settings > Privacy & Security > Open Anyway, or clear the quarantine flag with `xattr -dr com.apple.quarantine /Applications/Kitty.app`. The Linux packages are not attached to a release yet: build them yourself with [LINUX-PACKAGING.md](LINUX-PACKAGING.md), or run the desktop app from source below.

For the Linux packages, Python 3.10+ with `PyYAML` and `jsonschema`, and the [Kiri](architecture.md) CLI on `PATH`, are still required on the host. Run an AppImage directly; install a `.deb` with the package manager:

```sh
chmod +x Kitty-0.2.1-x86_64.AppImage && ./Kitty-0.2.1-x86_64.AppImage
sudo apt install ./kitty_0.2.1_amd64.deb
```

The reproducible build and launch-verification path is in [LINUX-PACKAGING.md](LINUX-PACKAGING.md).

## CLI — `kitty`

The Python distribution is [`kitty-game-composer`](https://pypi.org/project/kitty-game-composer/) on PyPI. Install it with pipx:

```sh
pipx install kitty-game-composer      # Python 3.10+
```

There is also a thin npm launcher, [`@kitty-game-composer/cli`](https://www.npmjs.com/package/@kitty-game-composer/cli):

```sh
npx @kitty-game-composer/cli --help   # needs the Python CLI above
```

The npm launcher finds the Python CLI; it does not install Python. See [cli-npm/README.md](../cli-npm/README.md). Once installed:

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

Templates, consoles, games and controllers live in their own repo, [EnzoVezzaro/game-composer-registry](https://github.com/EnzoVezzaro/game-composer-registry). To contribute a game, console or controller, open an issue or pull request there; the format and the evidence bar are in [REGISTRY.md](REGISTRY.md) and that repo's CONTRIBUTING guide. The registry lists only games whose licence allows redistribution.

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
