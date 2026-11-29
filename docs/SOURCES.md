# Sources: remote URL or local path, for every kind

Owner rule: *"Consoles can be remote (URL) or local (path). The same goes for games, controllers, the runtime (for example a Docker image), etc."* The manifest is the source of truth, so every kind must be declarable in `gamecomposer.yml` in both forms, and every layer above it must accept both.

- **Remote** means an `https://` URL with a required SHA-256 pin for files, or an image reference with an optional `@sha256:` digest for the runtime. A remote file is downloaded once, verified, and cached content-addressed (`.gamecomposer/cache/<sha256>/<file>` for projects, `library/files/<aa>/<sha256>/<file>` for the Library). A mismatch is a clear error and nothing is saved or started.
- **Local** means a `./` path resolved against the manifest's folder (and kept inside it), or an absolute path. It is resolved, checked, and hashed for the record. No network is used, and nothing is uploaded.
- **Security:** only `https://` (no `http://`, `file://` or other schemes, no `user:pass@`, no redirect off HTTPS). `./` paths cannot escape the project, symlinks included. Absolute paths cannot contain `.` or `..`. Mount targets under `/gamecomposer/{game,emulator,saves,user,controller}` are reserved. Writable folders (`saves`, `writable`) stay project-relative.

Spec: [GAMECOMPOSER-SPEC.md §4.5](GAMECOMPOSER-SPEC.md). Runnable examples: [`examples/sources/local`](../examples/sources/local/gamecomposer.yml), [`remote`](../examples/sources/remote/gamecomposer.yml), [`mixed`](../examples/sources/mixed/gamecomposer.yml).

## Matrix

Legend: ✅ supported · ◐ partial · ❌ missing · — not applicable by design. "Before" is `origin/main` at `202c0fd` (2026-11-29); "after" is this branch.

### Manifest: schema, Python validation and normalization, `kitty config`, `kitty up`

| Kind | Form | Before | After |
| --- | --- | --- | --- |
| Emulator core / player file (`emulator.source`) | URL + SHA | ✅ | ✅ |
| | Local path | ◐ `./` only | ✅ `./` or absolute, optional pin |
| Game ROM (`game.source`) | URL + SHA | ✅ | ✅ |
| | Local path | ◐ `./` only | ✅ `./` or absolute, optional pin |
| Controller profile / layout (`controls.profile`) | URL + SHA | ❌ (mapping only) | ✅ mounted at `/gamecomposer/controller/` |
| | Local path | ❌ | ✅ |
| Runtime (`environment.image` / `.build`) | Image ref + digest | ◐ any string, digest unchecked | ✅ `name[:tag][@sha256:<64 hex>]` validated |
| | Local build context | ◐ `./` only | ✅ `./` or absolute |
| Template (`template`) | URL + SHA / registry id | ❌ | ✅ verified by `kitty up` |
| | Local folder | ❌ | ✅ must exist |
| Extra mounts (`storage.mounts`) | URL + SHA | ❌ | ✅ read-only file |
| | Local path | ❌ | ✅ read-only file or folder |
| Saves / writable (`storage.saves`, `.writable`) | URL | — | — writable state cannot be pinned |
| | Local path | ✅ `./` | ✅ `./` |
| `kitty config` | resolved locations | ◐ normalized `./` strings | ✅ `x-resolved`: absolute path, or URL + pin + cache file |
| `kitty up` | uses both forms | ◐ emulator and game only | ✅ every kind (real runs below) |

### Library (Python `library.py` / `library_sources.py`, API `library.addSource`)

| Kind | Form | Before | After |
| --- | --- | --- | --- |
| Console | URL + SHA | ◐ emulator via `addFromUrl`, pin optional, no base console | ✅ pin required, `baseId` names the registry console that supplies runtime and player |
| | Local path | ❌ | ✅ core file (copied, hashed) or build-context folder (hashed in place) |
| Game | URL + SHA | ◐ pin optional | ✅ pin required (`addSource`); `addFromUrl` kept for compatibility |
| | Local path | ✅ file or folder | ✅ |
| Controller | URL + SHA | ❌ registry configs only | ✅ JSON profile, validated |
| | Local path | ❌ | ✅ |
| Create from those items | both | ❌ | ✅ URL items keep their pin in the manifest and seed the project cache; local items are copied in as `./` paths |
| URL file name in the store | — | ❌ stored under the temp name (`url-7_vb2lqc`), extension lost | ✅ keeps the URL's file name (bug found in the real-app check) |

### Registry client (`registry.py`, `local_catalog.py`, `catalog_db.py`)

| Kind | Form | Before | After |
| --- | --- | --- | --- |
| Templates, consoles, games, controllers | Pinned URL | ✅ every file checked against the index SHA-256, blob cache | ✅ unchanged |
| | Local (bundled `localPath`, `file://` index for tests) | ✅ | ✅ unchanged. `Registry.download` still accepts `file:` for the test registry; user-facing entry points (`library.addSource`, template sources, manifests) check `https://` first |

### Desktop app

| Surface | Form | Before | After |
| --- | --- | --- | --- |
| Library → Add console | URL / path | ❌ registry setup only | ✅ "Registry setup / URL or file" tabs, then a URL / Local path toggle with **Choose file…** and **Choose folder…** |
| Library → Add game | URL / path | ◐ path only | ✅ "File on this computer / URL" tabs |
| Library → Add controller | URL / path | ❌ | ✅ like consoles, file picker only (a profile is one file) |
| Library cards | provenance | — | ✅ "from a pinned URL", "from a local file", "from a local folder" |
| Create → template | registry id | ✅ | ✅ |
| | URL + SHA / local folder | ❌ | ✅ "Template URL or folder" source card |
| Create → library set | URL / path items | ◐ registry/config consoles and controllers only | ✅ |
| Create → local ROM | path | ✅ | ✅ |
| Create → URL sources | emulator + game URL | ✅ (pin computed by fetching) | ✅ unchanged |

### SDK (`@kitty-game-composer/sdk`)

| Item | Before | After |
| --- | --- | --- |
| Manifest types | ◐ emulator/game sources; `path` documented as `./` only | ✅ `FileSource`, `TemplateSource`, `MountSource`, `controls.profile`, `storage.mounts`, `template`, image digest |
| `parseConfig` checks | ◐ URL checks on emulator/game only | ✅ every source: https only, no credentials, pin required, safe paths (`invalid_path`), image digest (`invalid_image`) |
| Helpers | — | ✅ `manifestSources`, `localPathProblem` |
| Operation types | ❌ | ✅ `library.addSource`, `sandbox.planTemplateSource`, `sandbox.createFromTemplateSource`, `LibrarySourceRequest`, `LibrarySourceItem`, `TemplateSourcePlan` |

## Evidence

- `kitty up` on throwaway copies of all three examples (Kiri, 2026-11-29): each served its player (HTTP 200) and the expected ROM digest, with the profile and mounts present in the guest. Remote pulled `python:3.12-alpine@sha256:c5ba…`. Log: [`evidence/sources/kitty-up-examples.txt`](evidence/sources/kitty-up-examples.txt). All three were removed with `kitty down`.
- Desktop app with a throwaway profile (`GC_QA_USER_DATA`, `GAMECOMPOSER_DATA_DIR`): consoles added from a local file and from a URL, a wrong pin refused, controllers added from a local file and a URL, then two worlds created and started from them (local core + local pad; URL core + URL pad). Screenshots: [`evidence/sources/app/`](evidence/sources/app/); manifests and status: [`evidence/sources/desktop-create-worlds.txt`](evidence/sources/desktop-create-worlds.txt). Both sandboxes were brought down and deleted. The controller URL was served by a local HTTPS server with a throwaway certificate, because no public JSON controller profile exists yet.
- Tests: `tests/sources/test_manifest_sources.py` (manifest × kind × form, errors, runtime mounts, download verification), `tests/registry/test_library_sources.py` (Library and template sources, Create), `sdk/test/sources.test.mjs` and `sdk/test/sources.types.ts`, `desktop/test/source-field.test.cjs`.

## Limits

- Absolute paths are machine-specific: `kitty export` copies `./` files only.
- No remote build context (archive URL): the remote runtime form is an image reference.
- `kitty config` and `core.load` require `maxBytes` on every URL source, so downloads are always bounded. The schema alone defaults it.
- A controller profile in the manifest is mounted for the player to read. The current players do not read it yet; the button mapping still comes from `controls.mapping`.
