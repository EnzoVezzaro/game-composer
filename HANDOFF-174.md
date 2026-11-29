# HANDOFF: item 174 (desktop wizard, registry, library, sandboxes overview, settings)

Project: **game-composer**, worktree `gc-wizard-174`, branch `EnzoVezzaro/gc-wizard-174`.
Base: `origin/main` at `161322c`. Phase A commit: `6abf436`. This file is committed on top of it.
Nothing is pushed in the main repo. The only push was to the separate public registry repo, which the owner authorised.

## 1. Owner requirements (item 174, merged from all the coordinator messages)

Original words: "The navigation in the desktop app is weird, and I can't edit the files. 1) templates in a remote location, preview without creating anything, create only on a Create button with name + description. 2) guided navigation and a wizard for creating the sandbox. 3) the sandboxes view shows status and all information of every running sandbox."

Scope added later, all still required:

1. **Registry/marketplace** (like Docker Hub / VS Code Marketplace / Steam): four kinds, Templates, Consoles, Games and Controllers.
   - Browsing: search, filter chips by kind and console.
   - Cards: icon/cover, name, publisher, version, license badge, size, and a "verified checksum" badge.
   - Detail page per entry: description, versions, license, source link, contents, compatible consoles/controllers.
   - Actions: "Add to library" and "Use in new sandbox".
2. **Sidebar sections:** Registry, Consoles (my consoles), Games (my games), Controllers, Sandboxes, plus a **gear at the bottom-left** that opens Settings.
3. **Games library accepts ANY game** (owner correction: no license gate, no homebrew filter, no licensing warnings in the library).
   - Adding: a file or folder, a title, a console/emulator, and an optional cover from disk.
   - Storage: hashed and stored in the user data dir, never uploaded.
   - Editable: title, console, cover, favorite, last played, notes.
   - The hosting restriction applies only to what *we* publish in the public registry repo.
4. **Guided flow** Catalog → Preview → Create wizard → Sandboxes.
   - Persistent breadcrumb/stepper, back always works, one primary action per screen.
   - Empty states say what to do next.
5. **Preview** is read-only: details plus the read-only manifest; nothing is created.
6. **Wizard steps:** 1 Source → 2 Name + description → 3 Configure → 4 Manifest → 5 Review & Create.
   - **1 Source:** a template, OR console + game + controller from the library or registry.
   - **2 Name + description:** the name is required, unique and validated.
   - **3 Configure:** a schema-driven form covering **every** property in `specs/game-compose.schema.json` v0.2.
     - Covers services (one or more), console, environment, emulator, game, controls via the controller picker, resources, storage, network, outputs, lifecycle and depends_on.
     - Enums become selects, required fields are marked, defaults are prefilled, and advanced fields sit under "Advanced".
     - New schema fields appear without hand-coding.
   - **4 Manifest:** an editable YAML editor with live validation and inline errors, synced both ways with step 3.
   - **5 Review & Create:** only Create creates (materialise + up). Cancel at any step creates nothing.
7. **Controllers:** show the layout visually and remap buttons per sandbox; the remap is written to `controls.mapping`.
8. **Portable `gamecomposer.yml`:** Export/Save as, Copy, Duplicate (new sandbox from it), and Import (from disk or URL into the wizard).
   - It must run identically with `gamecompose --file <it> up`.
   - Local-only game files are referenced as **path + sha256**, and import shows a "file needed on the other machine" note.
9. **Editing existing sandboxes:** open the manifest in the same editor, validate, save, and apply (re-create after confirmation).
10. **Sandboxes overview:** built on item 173's multi-instance model, read from Kiri.
    - Every instance shows name, description, template, console, status, uptime, CPU/RAM, port/URL, health and last action.
    - Summary counts at the top.
    - Selecting one shows the manifest, logs, events and actions.
11. **Settings screen,** grouped:
    - **Appearance:** theme light/dark/system, accent, density, reduced motion.
    - **Language:** English and Spanish at least. Every UI string goes through one i18n table; no hard-coded copy.
    - **Runtime:** Kiri path/socket and detected version, the Python interpreter with re-detect, default resources, port range for instances.
    - **Registry:** URL, pinned version, cache size + clear, offline mode.
    - **Library:** data folder and "open in Finder".
    - **Sandboxes:** default restart policy, confirm before down, keep data on down.
    - **Controllers:** default profile per console.
    - **Menu bar:** item 175 owns the tray; only expose its existing `showInMenuBar` key.
    - **Updates/About:** versions, licenses.
    - **Storage:** one versioned JSON in the user data dir, with defaults, validation and migration. Changes apply live, or the screen says "restart needed". Reset per group.
12. **Product name** lives in ONE constant. Items 167/177 are rebranding to "Kitty" with the same asset file names.
13. **Covers/icons:** licensed assets or generated neutral placeholders only; no copyrighted box art.

## 2. Done and verified (phase A, commit 6abf436)

### Public registry: https://github.com/EnzoVezzaro/game-composer-registry
- Pinned at commit `fddd40bd15b9646b41bc1b55983f3a19ee3ee0c7` (tag `v1.0.0`). The `index.json` sha256 is `2cbb974fba9cb28b0349e6801158100408ff46dceb3efe0a51957a368a40e09b`.
  - Item 212 advanced the pin to `ecdb90a49a0a7e5115421c53731a61543dde1f9a` (tag `2026.11.29`, SHA-256 `75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830`); the values above are the phase-A snapshot.
- 17 entries:
  - 10 templates.
  - Consoles `jsnes-nes` and `emulatorjs-snes`, each with an image build context.
  - Games `8bit-table-tennis` (MIT; the .nes is bundled) and `pocket-bugs` (MIT; URL + sha256 only, not re-hosted).
  - Controllers `nes-pad`, `snes-pad`, `keyboard`, with layout SVGs that use `data-button` attributes.
- `tools/build_index.py` in that repo regenerates every hash.
- Public commits use the noreply email `13741335+EnzoVezzaro@users.noreply.github.com`; keep it that way.
- To update it: clone, edit, run `python3 tools/build_index.py`, commit, push a new tag. Then update `REGISTRY_COMMIT` and `REGISTRY_INDEX_SHA256` in `gamecomposer/registry.py`.
- Anonymous fetch proof: `tests/registry/anonymous-fetch.log` (HTTP 200; 88 files, 0 mismatches).

### Python (`gamecomposer/`)
- `registry.py`:
  - `Registry(index_url, cache, fetch, index_sha256)` with `.catalog()`, `.entries(kind, query, platform)`, `.entry()`, `.file()` and `.download()`.
  - Every file is checked against its sha256 and cached by content.
  - Offline it falls back to the cache with `state: "offline"`, message `Offline, showing cached catalog`.
  - `data_dir()` and `cache_dir()` honour `GAMECOMPOSER_DATA_DIR` and `GAMECOMPOSER_CACHE_DIR`. `GAMECOMPOSER_REGISTRY_URL` overrides the index.
- `preview.py`:
  - `preview(registry, kind, id)` is read-only.
  - `validate_text(text)` returns `{ok, document, errors:[{path,message}]}`.
  - `summarize(document)`.
  - `compose(...)` builds a manifest from console + game + controller with a remap.
- `library.py`:
  - `Library(root)` with `add_from_registry`, `add_local_game` (copies into `<data>/library/files/<sha>/`, no license gate), `add_local_folder`, `update_game`, `mark_played`, `set_favorite`, `remove`.
  - `game_source()` returns the verified ROM.
- `sandboxes.py`:
  - `Sandboxes(registry, root, runner)` with `check_name`, `plan_template`, `create_from_template` and `create_from_parts`. Creation is staged, validated with `core.load`, then atomically renamed into `<data>/sandboxes/<slug>/` along with a `project.json`.
  - `start` (hands off to `api.execute(..., "up")`), `list`, `get`, `read_manifest`, `save_manifest` (validates and keeps a `.bak`).
- `api.py`:
  - `request(operation, payload)` and `request_json(op, json)` return `{ok,data}` or `{ok:false,error:{type,message}}`.
  - The operations are listed in `REGISTRY_OPERATIONS`.
  - The payload may carry `registryUrl`, `cacheDir` and `dataDir`.
- `core.py`: `validate_document`, `schema_problems` and `parse_text` are split out of `load()`, with no behaviour change.
- SDK: `sdk/src/registry.ts` holds the types, exported from `index.ts`. Built `sdk/dist/registry.*` is force-added because `dist/` is gitignored.
- Docs: `docs/REGISTRY.md`.

### Checks run at 6abf436
- `.venv/bin/python -m pytest tests -q --ignore=tests/url-source/test_url_source.py` gave **125 passed**, including 27 in `tests/registry/test_registry.py`, which uses a fake in-memory registry and no network.
- `cd desktop && npm test` gave **81 pass**; `npm run check` is OK.
- `cd sdk && npm test` gave **17 pass**.
- `git diff --check` is clean.
- `tests/registry/live-registry-smoke.log`: a run against the real registry. All entries previewed, and projects were created from template 07 and from parts. They were not started.
- The `.venv` is local and gitignored: `python3 -m venv .venv && .venv/bin/pip install -e . pytest`.

## 3. In progress

Nothing is half-written. No phase B code exists yet; I had only read the desktop structure.

## 4. Left to do, in order

The coordinator's rule: **do not edit `desktop/src/renderer.js`, `index.html`, `styles.css`, `main.cjs`, `preload.cjs` or `gamecomposer/runtime.py` until the coordinator says item 173 is merged.** Until then, work only in NEW files.

### B1. Python additions (allowed now; these files belong to 174)
1. **Schema:** in `specs/game-compose.schema.json` (`$defs.source`, first `oneOf` branch), allow an optional `sha256` on path sources.
2. **Hash check in core:** in `core._normalize_source`, when a path source has a `sha256`, hash the file and raise `ManifestError` on a mismatch. `load()` runs on `up`, so `up` checks it. After 173 merges, also check that `runtime.py` reads through `core.load`.
3. Tests for the schema change in `tests/schema` or `tests/registry`.
4. **Local games in created projects:** in `sandboxes.create_from_parts`, write `sha256` on the game's path source for local and library games.
5. **New `api.request` operations** (with tests):
   - `manifest.parse` (text → `{ok, document, errors}`).
   - `manifest.dump` (document → YAML text plus validation). The renderer has no YAML library, so YAML↔object sync goes through Python, which uses one PyYAML implementation.
   - `manifest.import` (file path or https URL → text, validation, and a `missingFiles:[{path, sha256}]` list for the "file needed on the other machine" note).
   - `sandbox.export` (copies the yml to a chosen path).
   - `sandbox.duplicate` (`create_from_template`-like, with `manifest_text` and no template).
   - `settings.*`, if settings are kept on the Python side. Recommendation: keep settings in Electron main, see B2.
6. A round-trip test: wizard document → yml → import → same yml. Plus CLI validation of an exported yml: `gamecompose --file <exported> config` must exit 0.

### B2. Desktop modules (new files only)
The renderer runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and CSP `script-src 'self'`, so there are no inline handlers. Existing modules use a UMD pattern (see `desktop/src/ui-core.js`): `module.exports` under Node, `window.GCxxx` in the browser. Tests are `node --test test/*.test.cjs`, with a mock DOM in `desktop/test/helpers/mock-dom.cjs`.

Planned design (make each view pure so it is testable):
- `desktop/src/product.js`: `PRODUCT_NAME` (currently 'Game Composer'; 177 will switch it to 'Kitty').
- `desktop/src/i18n/en.js`, `es.js`, `i18n.js`: `t(key, params)`, `setLocale`.
  - Use `.js` dictionaries rather than `.json`, because the sandboxed renderer cannot `require` JSON and file:// `fetch` is unreliable. Tell the coordinator about this deviation.
  - Test: every key in `en` exists in `es` and vice versa, and every `t('...')` key used in `desktop/src/**/*.js` exists.
- `desktop/src/html.js`: an escape helper and a safe template helper. Every registry and user string must be escaped.
- `desktop/src/nav.js`: routes (`registry`, `registry/detail`, `consoles`, `games`, `controllers`, `wizard/<step>`, `sandboxes`, `sandboxes/<id>`, `settings/<group>`), a back stack, and breadcrumb data.
- `desktop/src/schema-form.js`:
  - Walk the schema (`$defs.service` and the root) into field descriptors: `{path, type, enum, required, advanced, label, default, min, max, pattern}`.
  - Render the form, and provide immutable `getAt`/`setAt` plus input parsing.
  - **Coverage test:** every property path in the schema has a field; the test fails if one is missing.
  - The schema gets to the renderer through a main-process IPC call (after 173), or by bundling it; in tests, `require` `specs/game-compose.schema.json`.
- `desktop/src/views/registry.js`: marketplace grid, chips, search, detail page.
- `desktop/src/views/library.js`: consoles, games (add file/folder, edit metadata, favorite), controllers.
- `desktop/src/views/controller.js`: draws the layout SVG and a remap `<select>` per button, using the `targets` list from the controller entry.
- `desktop/src/views/wizard.js`: a reducer `(state, action) → state` plus `render(state, t)`; steps as in §1.6.
- `desktop/src/views/sandboxes.js`: summary counts, instance table, detail panel. Takes instance objects in 173's shape.
- `desktop/src/views/settings.js` and `desktop/src/settings-schema.js` (UMD defaults + validation, shared).
- `desktop/src/settings-store.cjs` (main process: load/save/migrate, versioned JSON in the user data dir).
  - Item 175 already has `desktop/src/settings.cjs` with `showInMenuBar`. Keep that same key and plan to merge into one store.
  - Tests: load, save, migrate, defaults, reset per group.
- Styles go in separate files under `desktop/src/styles/*.css`, linked from `index.html` after 173. Use `:root` tokens with light and dark themes.

### B3. After the coordinator says 173 is merged
1. `git fetch && git rebase origin/main` (resolve conflicts in `api.py`/`core.py` if any).
2. Wire in the views:
   - `index.html`: sidebar, gear, script tags.
   - `preload.cjs`: expose `registryRequest(op, payload)`, settings get/set, file pickers.
   - `main.cjs`: an IPC handler that calls Python `gamecomposer.api.request_json` through a new bridge function (`python-api-bridge.cjs` currently runs only `execute`; add a sibling script that prints `request_json(sys.argv[1], sys.argv[2])`), plus a settings store and dialogs.
   - `renderer.js`: mount the shell.
3. Sandboxes overview from 173's instance list (Kiri).
4. Apply settings: theme, locale, default resources and port range passed into create.

### B4. Acceptance to prove (nothing below is proven yet)
- Drive the real desktop app with `orca computer` (computer use). Use a browser only if needed, and then only Ego Lite, never its "Personal" space.
- Only create/stop/remove containers you created. Do not restart the Kiri daemon. Clean up afterwards.
- Real-app screenshots of:
  - The catalog loaded from the remote registry.
  - Registry search, a filter, and a detail page for each kind.
  - Preview, and each wizard step.
  - The Consoles and Games library with a favorite added from the registry and one local file added.
  - A controller remap reflected in the manifest.
  - A sandbox created from a template, running with its game visible.
  - A sandbox created from console + game + controller, running with its game visible.
  - The overview with 2+ sandboxes.
  - Editing a manifest: a validation error, then a valid save.
  - Export/Import/Duplicate.
  - Each Settings group, the app in light and in dark, and in Spanish.
- Checks:
  - `cd desktop && npm test && npm run check`
  - `.venv/bin/python -m pytest tests --ignore=tests/url-source/test_url_source.py`
  - `cd sdk && npm test`
  - `git diff --check`
- Commit locally. Report the branch, SHAs, test counts, screenshots and anything unverified.

## 5. Known failing / flaky tests
- `tests/configs/test_player_port_and_readiness.py::test_strict_readiness_fails_with_stage_and_transport_error` failed once and passed on rerun. It already existed and 174 did not touch it.
- Nothing else fails at 6abf436.

## 6. Decisions already made, and why
- **Repo name `game-composer-registry`** (not `-templates`): it holds four kinds now and did not exist yet when the scope grew. One `index.json` with a `kind` field.
- **Pin by commit SHA plus index sha256:** immutable, so clients detect any tampering. A non-default URL (env var) is not pinned to a digest.
- **Pocket Bugs ROM not re-hosted:** the repo is MIT with CC0 art, but the ROM contains compiled third-party code. To stay conservative it is a pinned upstream URL + sha256, downloaded at create time. 8-Bit Table Tennis is clearly MIT by its author, so it is bundled.
- **Local games are copied into the data dir** (content-addressed). That follows the owner correction "stored and hashed locally in the user data dir". The original path is kept as `originalPath`.
- **YAML parsing stays in Python** (PyYAML), so there is one parser and one validator, the same one the CLI uses.
- **Schema change approved by the coordinator:** an optional `sha256` on path sources, checked at load/up.
- **Error envelope:** `{ok, data}` or `{ok:false, error:{type,message}}`, matching the AGENTS.md API envelope rule.

## 7. Coordination constraints
- **Item 173** (worktree `gc-multi-173`): multi-instance sandboxes. It owns `desktop/src/{renderer.js,index.html,styles.css,main.cjs,preload.cjs}` and `gamecomposer/runtime.py` until the coordinator announces "173 merged".
- **Item 175:** tray/menu bar. It owns `desktop/src/settings.cjs` (`showInMenuBar`).
- **Items 167/177:** Kitty rebrand (brand assets, same file names). Use a single product-name constant.
- **Pushing:** no push, PR or merge of the main repo without the owner's yes. The registry repo is the only authorised public push.
- **Coordinator contact:** `orca orchestration` CLI, coordinator session `c84fdc57-d970-4cf0-8006-c8b26594378c`, task `task_476857dcb05b`.

## 8. How to run
- Python env: `python3 -m venv .venv && .venv/bin/pip install -e . pytest`.
- Desktop app: `cd desktop && npm ci && npm start` (Electron). QA launch helpers are in `desktop/scripts/`.
- CLI: `.venv/bin/gamecompose --file <manifest> config|up|status|down`.
- Registry API by hand: `.venv/bin/python -c "from gamecomposer.api import request; print(request('registry.catalog', {}))"`.
