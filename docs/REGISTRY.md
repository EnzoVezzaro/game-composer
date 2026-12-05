# Registry, library and sandbox creation

## Public registry (separate repo)

Templates, consoles, games and controllers live in their own repository,
[`EnzoVezzaro/game-composer-registry`](https://github.com/EnzoVezzaro/game-composer-registry),
which is managed and released separately from this app. Everything is listed in one `index.json`, with one
`kind` field per entry. Its README documents the entry format, and its `tools/validate.py` and CI check every
change.

The app reads the index from a pinned commit:

- commit `a5009d4db71614ae0480a2811696fd8fcfc3dce2` (tag `2026.12.05`)
- index SHA-256 `75b96c19290a248a5a3ddd37e39af83966e867cc6a78424fb1ccd24f8e52f6eb`

What the registry holds at the pinned commit:

Hosting rule for that repo only: a game binary is stored there only when its upstream license clearly allows
redistribution (8-Bit Table Tennis, MIT). Pocket Bugs (MIT) is linked by pinned upstream URL and SHA-256
instead of being re-hosted. Covers and icons are generated placeholders. Kitty itself does not bundle or link
commercial ROMs, BIOS files or firmware; you can load any game file from your own computer.

| Kind | Count | Notes |
|---|---|---|
| Templates | 10 | NES and SNES sandboxes |
| Consoles | 20 | JSNES (NES) and 18 EmulatorJS cores: NES (fceumm, nestopia), SNES (snes9x, plus the original EmulatorJS SNES entry), Game Boy and Game Boy Color (gambatte, mGBA), GBA (mGBA), Mega Drive / Genesis (Genesis Plus GX, PicoDrive), Master System (SMS Plus, PicoDrive), Atari 2600 (Stella), Atari 5200 (a5200), Atari Lynx (Handy), Neo Geo Pocket and WonderSwan (Mednafen), Virtual Boy (Beetle VB) |
| Games | 46 | Open-licensed homebrew. Bundled only when the upstream license allows it, otherwise pinned by upstream URL and SHA-256 |
| Controllers | 20 | A pad per platform (including Mega Drive 6-button, Lynx and 5200 pads), Xbox-style, PlayStation-style, 8BitDo-style and Switch Pro-style gamepads, an 8-button arcade stick, a phone pad (QR) and the keyboard |

Built in, not in the registry: the N64 console (gopher64 1.2.4), its pad and the example game *Tortimer*.
The app adds them from `gamecomposer/local_catalog.py`, because the N64 image is built from
[`examples/n64`](../examples/n64) in this repo.

### Pinning

The pin is two constants in `gamecomposer/registry.py`: `REGISTRY_COMMIT` and `REGISTRY_INDEX_SHA256`.
The default index URL is

```
https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/<REGISTRY_COMMIT>/index.json
```

and every file path in the index is relative to the same commit. The client rejects an index whose SHA-256 does
not match the pin, and a file or upstream download whose size or SHA-256 does not match its entry. To move the app
to a new registry release:

1. Take the commit SHA from the registry repo (a commit, never a branch).
2. `curl -sL https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/<sha>/index.json | shasum -a 256`
3. Update both constants, run the Python suite (`tests/registry`), and note the change in `CHANGELOG.md`.

The SDK exposes the same rule as `registryIndexUrl(commit)`.

### Refresh an existing EmulatorJS world copy

A registry refresh updates the catalog used for new worlds. An existing world
builds from the player files in its own manifest's `environment.build` folder.
Update a copy when a newer registry version fixes that player.

1. Stop the world and back up the entire world directory, including the manifest,
   ROM, configured saves directory, and any `.gamecomposer/instances` data.
   Work on a separate copy. Keep the original and backup until you have loaded
   a checkpoint in the copy. If you use an absolute source path, check that the
   copy still points to the intended file before starting it.
2. Use the same console and core from the updated pinned index. Check the old
   player files against their original pin. If those files were customized or
   you cannot identify their original pin, review the differences before
   replacing anything. Verify the new `player.html` and `serve.py` against
   their SHA-256 values in the updated index, then replace those two files in
   the copy's build folder. Keep the manifest, ROM and storage paths intact.
3. Open the copy as a project in Kitty and start it. The changed build folder
   triggers a rebuild. Play the game and load a known checkpoint. Once this
   player supports checkpoints, a successful Save writes under
   `emulatorjs/<core>/<ROM SHA-256>/slot-<n>.state` in the configured saves
   directory. Take a fresh backup after saving. To roll back the player files,
   stop the copy and put back its original `player.html` and `serve.py`.

Browser-managed EmulatorJS states stay in the browser profile. Copying the
world does not transfer them. A success message from a player that never wrote
a checkpoint cannot be recovered as a save.

### Using another index

Set `GAMECOMPOSER_REGISTRY_URL` to another index (`https://` or `file://`), for example a local checkout of the
registry repo while you work on it:

```sh
GAMECOMPOSER_REGISTRY_URL=file:///path/to/game-composer-registry/index.json kitty registry ls
```

A non-default URL is not checked against the pinned index digest (files still are), and the built-in N64
entries are not added to it.

### From the command line

```sh
kitty registry ls [--kind console|game|controller|template] [--platform gba]
kitty registry search mednafen
kitty registry show ejs-gba-mgba
kitty registry platforms
kitty registry refresh          # fetch again and update the offline cache
```

Every command takes `--json` and prints `{state, message, url, version, count, entries}` (`show` prints `entry`,
`platforms` prints `platforms`). Offline, the cached index is used and the notice goes to stderr. Exit code 1
means the registry is unreachable with nothing cached, 2 means a bad id or an invalid index.

### Contributing entries

Contributions go to the registry repo, not here. Open a pull request on
[`game-composer-registry`](https://github.com/EnzoVezzaro/game-composer-registry): add the entry and its files,
rebuild `index.json` with `tools/build_index.py`, run `tools/validate.py`, and include the license notice for
each game under `licenses/`. Only freely redistributable homebrew is accepted, and consoles must not need a BIOS.
When a registry release is tagged, a pull request here bumps the pin (see [Pinning](#pinning)).
To add or change a **game, console or controller**, open an issue or pull request at
[EnzoVezzaro/game-composer-registry](https://github.com/EnzoVezzaro/game-composer-registry).
Include the licence and a pinned HTTPS URL with SHA-256 for every asset, and only re-host a binary when its
licence allows redistribution. New entries need a real Kiri session as evidence; the registry repo's
`tools/validate.py` checks the format, pins and licences in its CI. The history of how the current catalog
was staged and imported is in [REGISTRY-EXPANSION.md](internal/REGISTRY-EXPANSION.md). App and CLI install channels are in [INSTALL.md](INSTALL.md).


## Entry shapes the client understands

All kinds have `kind`, `id`, `name`, `files` (each `{path, size, sha256}`) and optional `version`, `publisher`,
`description`, `license`, `tags`, `verified`. The client also checks these fields when they are present:

| Kind | Fields |
|---|---|
| `console` | `platform`, `model`, `emulator {name, version, source {url, sha256}}`, `core` (EmulatorJS core id), `supportedControls`, `buildContext`, `manifest` (service fragment), `icon` |
| `game` | `platform`, `consoles` (console ids), `rom {fileName, bundled, path or https url, sha256, size}`, `licenseFile`, `sourceUrl`, `cover` |
| `controller` | `buttons`, `defaultMapping {platform: {button: target}}`, `keyboardFallback`, `targets`, `layout`, `virtual` |
| `template` | `consoles` (platform ids), `manifest`, `uses`, `assets`, `icon` |

An entry's platforms are its `platform`, a template's `consoles`, or a controller's `defaultMapping` keys
(`entry_platforms()` in Python, `entryPlatforms()` in the SDK). Discover's platform filter, Settings >
Controllers & input and `kitty registry ls --platform` all use that rule. Settings picks a default controller per
platform: a dedicated pad first, then a generic gamepad, then the phone pad.

## Python modules

| Module | Job |
|---|---|
| `registry.py` | Fetch `index.json`, verify, cache in the user cache folder, fall back to the cache offline (`state: "offline"`, message `Offline, showing cached catalog`). Content-addressed blob cache for files. |
| `registry_cli.py` | The `registry` subcommands above. |
| `local_catalog.py` | Adds the built-in N64 console, pad and game to the default catalog. |
| `preview.py` | `preview(kind, id)` returns what the UI shows (services, consoles, resources, ports, controls, assets, sizes, licenses, manifest text, validation) without creating anything. `validate_text()` returns inline errors `[{path, message}]`. `compose()` builds a manifest from console + game + controller. |
| `library.py` | "My consoles", "My games", controllers. Users can add any game file or folder from their own disk, with no license check. The file is copied into the user data folder, hashed with SHA-256 for integrity, and never uploaded. Title, console, cover, favorite, last played and notes are editable. |
| `sandboxes.py` | `create_from_template` / `create_from_parts` stage a named project in `<data>/sandboxes/<slug>/`, validate it with `core.load`, then move it into place. They start it only with `start=True`, which hands off to the normal `up` path. `save_manifest` validates, keeps a `.bak`, and saves. |
| `api.py` | `request(operation, payload)` / `request_json(...)` give a JSON envelope `{ok, data}` or `{ok: false, error}` for the desktop app. |

Data folder: `GAMECOMPOSER_DATA_DIR`, else `~/Library/Application Support/Game Composer` (macOS),
`%APPDATA%\Game Composer` (Windows), `$XDG_DATA_HOME/game-composer` (Linux).
Cache: `GAMECOMPOSER_CACHE_DIR`, else the platform cache folder.

Tests: `tests/registry/test_registry.py` uses a fake in-memory registry and needs no network.
`tests/registry/test_registry_expanded.py` checks the expanded entry shapes and the CLI against
`tests/registry/fixtures/expanded-index.json`, a trimmed copy of the public index.
The `.log` files in `tests/registry/` are dated evidence from the earlier `v1.0.0` pin; a fresh
live check of the `2026.11.29` pin is recorded in [REPORT.md](internal/REPORT.md); the `2026.11.29.1` pin was checked in the desktop app on 2026-12-05 (Discover counts plus a Mega Drive, Lynx and Atari 5200 world with input), see [desktop/docs/screenshots/registry-2026-11-29-1](../desktop/docs/screenshots/registry-2026-11-29-1/README.md).
`2026.12.05` changes only player files; entries and counts are the same as `2026.11.29.1`. It regenerates the 20 console and 12 template player pages from the current Kitty player shell, and ships the shell's EmulatorJS checkpoint server as `serve.py` in all 24 EmulatorJS image folders (19 consoles and the 5 SNES template images), so Save/Load in those worlds writes checkpoints to the world's save folder. Known issue, not changed by this release: Pocket Bugs (SNES templates) goes to a black screen after START. That screen is the same on the previous template page, so continued play and a visible checkpoint restore were checked on Kit's Rooftop Run instead (see the registry CHANGELOG).
`tests/registry/test_registry_pin.py` checks the pin against `tests/registry/fixtures/pinned-index-2026.12.05.json`, a byte-for-byte copy of the pinned index.
