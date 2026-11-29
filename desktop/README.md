<p><img src="assets/brand/lockup-light.svg" alt="Kitty" width="304" /></p>

# Kitty Desktop

Electron app for creating and running `gamecomposer.yml` projects (a template, a registry console and game, or your own file) and managing their Kiri sandboxes through the Kitty SDK and the shared Python API.

The macOS arm64 build is on the [v0.2.1 release](https://github.com/EnzoVezzaro/game-composer/releases/tag/v0.2.1); Linux AppImage and .deb packages build from [docs/LINUX-PACKAGING.md](../docs/LINUX-PACKAGING.md). All channels are in [Get Kitty](../docs/INSTALL.md). To work on the app, run it from source below.

## Development setup

From the repository root:

```sh
uv venv && uv pip install -e .        # or: python3 -m venv .venv && .venv/bin/python -m pip install -e .
npm --prefix sdk ci && npm --prefix sdk run build
npm --prefix desktop ci
npm --prefix desktop start
```

The app finds its Python interpreter on its own, in this order: `GAMECOMPOSER_PYTHON`, the repository `.venv`, then `python3` / `python` on `PATH`. It uses the first one that can import `yaml`, `jsonschema` and `gamecomposer`. If none can, the Project view shows one message with the exact install command and a **Check again** button.

## What it does

- **Studio:** home base, with runtime and registry status, open projects and quick-start cards.
- **Discover:** the registry's templates, consoles, games and controllers, each with its licence and size before anything downloads.
- **Library:** your consoles, games and controllers, stored in a local SQLite catalog ([docs/CATALOG-DATABASE.md](../docs/CATALOG-DATABASE.md)). Games can be any file on your disk; Kitty hashes it locally and never uploads it.
- **Create:** pick a console, game and controller, configure, then review the generated manifest before launch. **Open file…** loads any manifest; it is validated by the Python API and parsed by the SDK.
- **Worlds:** one card per project. Up, Stop, Logs and Down follow each sandbox's live Kiri state. Status is **Unknown** until a real `status` result arrives, and destructive actions ask first.
- **Settings:** the Python and Kiri values the app actually uses, theme and accent, language (EN/ES), and a live controller test.
- **Player:** a native window on the guest's loopback player, with an overlay for pause, reset, save slots, volume, speed, keymap and an on-screen pad. A phone can pair as a controller by QR code on the same network.
- Errors name the cause and the next step. For example, when Kiri is missing: "Install and start Kiri, make sure the kiri command is on PATH, then press Refresh status."

## Multiple sandbox instances

Each project can have several independent instances. Use **New instance** to start another copy of the same manifest; each instance receives its own Kiri containers, save/user-data directories, and host port. Sandboxes are rebuilt from Kiri's labels when the app opens, so closing the app does not stop them. A row's Up, Stop, Logs, and Down actions target that row's service and instance; the toolbar actions target the displayed instances. The matching CLI commands are `kitty --new up` and `kitty -i ID down`; `kitty ls --json` lists all Kiri-managed instances. See [../docs/instances.md](../docs/instances.md) for the identity and listing contract.

## Checks

```sh
npm --prefix desktop run check   # syntax check of every source and script
npm --prefix desktop test        # bridge, IPC handlers, interpreter discovery, templates, sandbox model, renderer
```

## QA without touching containers

`npx electron scripts/qa-launch.cjs` (from `desktop/`) runs the real app, but refuses `up`, `stop` and `down` with the runtime's own "Kiri CLI is required" message. `status` and `logs` still reach Kiri, read-only. `scripts/capture.cjs` drives that app and writes screenshots. See [docs/ux-review-164.md](docs/ux-review-164.md).

Brand assets live in `assets/brand/`.
