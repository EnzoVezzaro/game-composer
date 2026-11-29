# Registry staging (publish only with owner approval)

This folder is a **staging catalog** in the exact format of the public
[`EnzoVezzaro/game-composer-registry`](https://github.com/EnzoVezzaro/game-composer-registry)
`index.json`: one `kind` field per entry, `schemaVersion: 1`, and path/size/
SHA-256 pins for every local file.

Nothing here is pushed or published. `gamecomposer/staging_catalog.py` merges
these entries into the *client-side* catalog when the pinned default registry
is used; the public index and its pinned digest are unchanged.

## Layout

- `catalog-spec.json` — editable source of truth (console cores/ports,
  controller mappings and game provenance).
- `generate.py` — regenerates `index.json`, image contexts, icons, layouts and
  license notices from the spec. It pins every generated file by SHA-256.
- `consoles/<id>/image/` — additive EmulatorJS player context (`Dockerfile`,
  `player.html`, `serve.py`). `player.html` is a generic player whose
  `EJS_core` comes from the spec; the page exposes `window.__GC_INPUT__` for
  deterministic input evidence.
- `licenses/` — one license notice per game. Database games keep a copy of the
  authoritative Homebrew Hub `game.json` (with `gameLicense`); single-project
  games keep the upstream LICENSE text where available.
- `games/` — reserved for future bundled assets; all staged games are pinned
  by canonical URL + SHA-256 today, so no third-party ROM bytes are committed.

## Regenerate

```sh
python registry-staging/generate.py
python -c "import json,sys; sys.path.insert(0,'.'); \
from gamecomposer.registry import validate_index; \
validate_index(json.load(open('registry-staging/index.json')))"
```

## Publishing (not done here)

Copy these paths into the public registry repo, add them to its `index.json`,
recompute the index SHA-256, update `REGISTRY_COMMIT` / `REGISTRY_INDEX_SHA256`
in `gamecomposer/registry.py` and `docs/REGISTRY.md`, and only then remove the
client-side staging merge. A license review of each upstream license is still
required before re-hosting game bytes.
