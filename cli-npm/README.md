# @kitty-game-composer/cli

A small npm launcher for the [Kitty](https://github.com/EnzoVezzaro/game-composer) game composer CLI. The CLI itself is the Python package [`kitty-game-composer`](https://pypi.org/project/kitty-game-composer/); this package finds it and runs it, so `kitty` works the same from npm or from pipx. See [Get Kitty](../docs/INSTALL.md) for every install channel.

## Install

> **Neither package is published yet** as of this writing: `kitty-game-composer` returns 404 on PyPI and `@kitty-game-composer/cli` returns 404 on npm. Until they land, install from source using [Get Kitty](../docs/INSTALL.md).

Install the Python CLI first:

```sh
pipx install kitty-game-composer
```

Then use the launcher without installing it, or install it globally:

```sh
npx @kitty-game-composer/cli --help
npm i -g @kitty-game-composer/cli
kitty --help
```

If you installed with pipx you already have a `kitty` command, and this package is optional. It is for people who prefer `npx`, or who want `kitty` managed next to their other npm tools.

## How it finds the CLI

1. A `kitty` on `PATH` that is a Python console script (what pip and pipx install). The launcher skips itself, npm shims, and native binaries with the same name, such as the kitty terminal emulator.
2. `python -m gamecomposer.cli`, trying `KITTY_PYTHON`, then `GAMECOMPOSER_PYTHON`, then `python3`, then `python`, and using the first one that can import the package.
3. Otherwise it prints the install command and exits with code `127`.

Arguments, standard input and output, and the exit code pass through unchanged. The launcher sets `KITTY_NPM_LAUNCHER=1` for the child so a wrapper script that calls it again cannot loop.

It has no dependencies, no install scripts, and makes no network calls. Node.js 18 or newer.

## Use

```sh
kitty config     # validate gamecomposer.yml, print normalized JSON
kitty up         # check digests, build the guest on Kiri, open the player
kitty ls --json  # every Kiri-managed instance
```

The full CLI reference is in the [user guide](https://github.com/EnzoVezzaro/game-composer/blob/main/docs/user-guide.md).

## License

MIT
