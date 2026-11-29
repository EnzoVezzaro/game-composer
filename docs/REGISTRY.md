# Registry, library and sandbox creation

## Public registry

Templates, consoles, games and controllers are published in the public repo
[`EnzoVezzaro/game-composer-registry`](https://github.com/EnzoVezzaro/game-composer-registry)
as a single `index.json` (one `kind` field per entry). The client reads it from a pinned commit:

- commit `fddd40bd15b9646b41bc1b55983f3a19ee3ee0c7` (tag `v1.0.0`)
- index SHA-256 `2cbb974fba9cb28b0349e6801158100408ff46dceb3efe0a51957a368a40e09b`

Both are constants in `gamecomposer/registry.py`. Set `GAMECOMPOSER_REGISTRY_URL` to use another
index (`https://` or `file://`); a non-default URL is not checked against the pinned index digest.
Every file listed in the index carries a size and SHA-256, and the client rejects a download that does not match.

Hosting rule for that repo only: a game binary is stored there only when its upstream license clearly allows
redistribution (8-Bit Table Tennis, MIT). Pocket Bugs (MIT) is linked by pinned upstream URL and SHA-256
instead of being re-hosted. Covers and icons are generated placeholders. Kitty itself does not bundle or link
commercial ROMs, BIOS files or firmware; you can load any game file from your own computer.

## Contributing to the registry

The registry is its own repo, not the app repo. To add or change a **game, console or controller**, open an
issue or pull request at [EnzoVezzaro/game-composer-registry](https://github.com/EnzoVezzaro/game-composer-registry).
Include the licence and a pinned HTTPS URL with SHA-256 for every asset, and only re-host a binary when its
licence allows redistribution. New entries need a real Kiri session as evidence before they move out of the
local [registry-staging/](../registry-staging) area; the format and the evidence bar are in
[REGISTRY-EXPANSION.md](REGISTRY-EXPANSION.md). App and CLI install channels are in [INSTALL.md](INSTALL.md).

## Python modules

| Module | Job |
|---|---|
| `registry.py` | Fetch `index.json`, verify, cache in the user cache folder, fall back to the cache offline (`state: "offline"`, message `Offline, showing cached catalog`). Content-addressed blob cache for files. |
| `preview.py` | `preview(kind, id)` returns what the UI shows (services, consoles, resources, ports, controls, assets, sizes, licenses, manifest text, validation) without creating anything. `validate_text()` returns inline errors `[{path, message}]`. `compose()` builds a manifest from console + game + controller. |
| `library.py` | "My consoles", "My games", controllers. Users can add any game file or folder from their own disk, with no license check. The file is copied into the user data folder, hashed with SHA-256 for integrity, and never uploaded. Title, console, cover, favorite, last played and notes are editable. |
| `sandboxes.py` | `create_from_template` / `create_from_parts` stage a named project in `<data>/sandboxes/<slug>/`, validate it with `core.load`, then move it into place. They start it only with `start=True`, which hands off to the normal `up` path. `save_manifest` validates, keeps a `.bak`, and saves. |
| `api.py` | `request(operation, payload)` / `request_json(...)` give a JSON envelope `{ok, data}` or `{ok: false, error}` for the desktop app. |

Data folder: `GAMECOMPOSER_DATA_DIR`, else `~/Library/Application Support/Game Composer` (macOS),
`%APPDATA%\Game Composer` (Windows), `$XDG_DATA_HOME/game-composer` (Linux).
Cache: `GAMECOMPOSER_CACHE_DIR`, else the platform cache folder.

Tests: `tests/registry/test_registry.py` uses a fake in-memory registry and needs no network.
`tests/registry/live-registry-smoke.log` records a run against the real pinned registry.
