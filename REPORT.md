# Integrated worker reports (CEO, 2026-11-29)

# Integrated worker reports (CEO, 2026-11-29)

# Item 212 — registry wiring (hy4 handoff)

Worktree: `gc-registry-hy4`, branch `ceo/gc-registry-hy4`, based on local `main` = `a710b81`.
Committed locally only; nothing was pushed, merged, deployed or written outside this worktree.

## Verified registry pin (fetched read-only from GitHub)

- Tag `2026.11.29` is an annotated tag object `c5b17ab29e71a309ba056add74c165fec8e20088`
  pointing at commit **`ecdb90a49a0a7e5115421c53731a61543dde1f9a`**.
- `index.json` fetched from
  `https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/ecdb90a49a0a7e5115421c53731a61543dde1f9a/index.json`
  is **158,321 bytes** with SHA-256
  **`75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830`**
  (matches the CEO's `75f02abd…` prefix).
- `version` = `2026.11.29`; entry counts: **10 templates / 15 consoles / 38 games / 14 controllers**
  (77 public entries; the client adds 6 local N64 entries for a merged catalog of 83).

Commands used to verify, with results:

```sh
curl -sS https://api.github.com/repos/EnzoVezzaro/game-composer-registry/git/ref/tags/2026.11.29
# -> tag object c5b17ab29e71a309ba056add74c165fec8e20088

curl -sS https://api.github.com/repos/EnzoVezzaro/game-composer-registry/git/tags/c5b17ab29e71a309ba056add74c165fec8e20088
# -> object.sha ecdb90a49a0a7e5115421c53731a61543dde1f9a (type commit)

curl -sS https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/ecdb90a49a0a7e5115421c53731a61543dde1f9a/index.json -o index.json
wc -c index.json && shasum -a 256 index.json
# -> 158321
# -> 75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830
```

## Changes made in this repo

- `gamecomposer/registry.py` — `REGISTRY_COMMIT = "ecdb90a49a0a7e5115421c53731a61543dde1f9a"`
  (tag `2026.11.29`) and `REGISTRY_INDEX_SHA256 = "75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830"`.
  `DEFAULT_INDEX_URL` and the client's SHA check derive from these automatically.
- `docs/REGISTRY.md` — same commit/tag/SHA, stale `TODO(registry-sha)` removed, counts already matched
  (10/15/38/14); a note points to this report for the fresh live check and marks the `.log` files as
  historical evidence from the `v1.0.0` pin.
- `README.md`, `landing/index.html` — removed stale `TODO(registry-sha)` comments; the published counts
  (10 templates / 15 consoles / 38 games / 14 controllers) already matched the verified index.
- `gamecomposer/catalog_seed.py` — docstring now describes the new registry instead of the old 2/2/3 snapshot.
- `docs/REGISTRY-EXPANSION.md`, `HANDOFF-174.md` — added notes that their `fddd40bd…` values are the
  historical snapshot and that item 212 advanced the pin; no historical evidence was rewritten.

No hardcoded pin existed in the SDK or desktop to change: `sdk/src/registry.ts` exposes
`registryIndexUrl(commit, repo?)` which takes the commit as a parameter, and the desktop settings view
derives the displayed pinned version from the 40-hex commit in the detected index URL. Both remain
consistent with the new pin and were verified by their suites.

## Verification commands and results (all green)

Environment: Python 3.14.7 venv at `.venv` with `PyYAML 6.0.4`, `jsonschema 4.26.0`, `pytest 9.2.0`;
Node v22.23.4 / npm 10.9.9, dependencies installed with `npm ci` from the committed lockfiles.

```sh
python3 -m venv .venv
.venv/bin/pip install 'PyYAML>=6,<7' 'jsonschema>=4.18,<5' pytest
.venv/bin/pip install -e .

.venv/bin/python -m pytest -q --ignore=tests/url-source/test_url_source.py
# -> 293 passed, 11 subtests passed in 26.99s; exit 0

.venv/bin/python tests/url-source/test_url_source.py
# -> --- result: 12/12 checks passed ---; exit 0
#    (standalone script; calls sys.exit, so excluded from pytest collection)

.venv/bin/python -m pytest -q tests/registry
# -> 98 passed; exit 0

npm --prefix sdk ci && npm --prefix sdk test
# -> # tests 22 / # pass 22 / # fail 0; exit 0

npm --prefix desktop ci && npm --prefix desktop test
# -> # tests 406 / # pass 406 / # fail 0; exit 0
```

CLI checks against the live pinned index (warm cache in a temporary `GAMECOMPOSER_CACHE_DIR`):

```sh
GAMECOMPOSER_CACHE_DIR=<tmp> .venv/bin/kitty registry ls --json
# -> state=online, version=2026.11.29, count=83,
#    url=https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/ecdb90a49a0a7e5115421c53731a61543dde1f9a/index.json

GAMECOMPOSER_CACHE_DIR=<tmp> .venv/bin/kitty registry ls --kind console --json
# -> count=16 (15 public consoles + built-in gopher64-n64)

GAMECOMPOSER_CACHE_DIR=<tmp> .venv/bin/kitty registry platforms
# -> platform table renders (a2600 1/3/4/0, gb 2/10/4/0, ...)
```

Offline fallback: with the cache warm, a fetcher raising `RegistryUnavailable` and `catalog(refresh=True)`
returned `state="offline"`, message `Offline, showing cached catalog`, version `2026.11.29`, 83 entries —
i.e. the cached index was reused as designed. No regressions were found; no fixes to the client were needed.

## Left

Nothing outstanding. The registry repo work was already done and pushed by the other worker; this repo is
pinned to it, all suites are green, and the change is committed locally with no push.

---

# Item 211 — Kitty macOS release build report

Date: 2026-11-29
Worktree: `/Users/mac/orca/workspaces/game-composer/gc-dmg-hy4`
Branch: `ceo/gc-dmg-hy4` (local commit only — nothing pushed)
Base: `main` at `a710b81` (integrated `main`; `origin/main` left at `66baed2`)

## Build

Built from this worktree with:

```sh
npm --prefix desktop run dist:mac
# = npm --prefix ../sdk run build && electron-builder --mac dmg --arm64 --publish never
```

electron-builder 26.18.1, Electron 38.8.6, macOS 26.6.2 (arm64).

- Artifact: `desktop/dist/Kitty-0.2.0-arm64.dmg`
- Size: 121,035,047 bytes (115 MiB)
- SHA-256: `c15f3c326d007952b236f339e9b0f671d3fcb23da826a17c11c27d458eb67faa`
- `hdiutil imageinfo`: `UDZO` read-only compressed image, GUID partition scheme
- `codesign -dv --verbose=4 desktop/dist/mac-arm64/Kitty.app`: ad-hoc signature,
  identifier `dev.kitty.gamecomposer`, thin arm64 Mach-O
- Bundled `Contents/Resources/repo/` contains `gamecomposer/`, `templates/`,
  `specs/game-compose.schema.json`, `sdk/dist/`, `sdk/node_modules/yaml/`,
  `desktop/virtual-controller/`, `registry-staging/`, `examples/`,
  `tests/catalog_seed/assets/` and `LICENSE` — every path the app reads at runtime.

## Salvaged WIP

From `/Users/mac/orca/workspaces/game-composer/gc-dmg` (not copied wholesale):

- `desktop/src/bundle-paths.cjs` + `desktop/test/bundle-paths.test.cjs` — resolve the
  repository root from `process.resourcesPath/repo` when packaged, from the checkout
  otherwise; the test also guards the electron-builder `extraResources` list. Its
  expected specs path was corrected to the actual bundled
  `repo/specs/game-compose.schema.json`.
- `desktop/src/python-locator.cjs` + its test — packaged-aware candidate order
  (`~/.kitty/python`, PATH, Homebrew), Python 3.10+ gate, dependency-only install
  command that never writes into the read-only bundle.
- Two one-line changes in `desktop/src/app.cjs` / `desktop/src/main.cjs` wiring the
  above into boot and `runtime:check`.
- `desktop/package.json` build config, `productName: Kitty`, and `dist:mac`.
- The ~4,200-line WIP `package-lock.json` diff was **not** adopted; the lock file was
  regenerated with `npm --prefix desktop install` against the reviewed `package.json`.

## Install and launch verification

1. `python3 -m venv "$HOME/.kitty/python"` and installed `PyYAML>=6,<7` and
   `jsonschema>=4.18,<5` there (PyYAML 6.0.4, jsonschema 4.26.0). This is the runtime
   the packaged locator expects; the bundle itself stays read-only.
2. `hdiutil attach desktop/dist/Kitty-0.2.0-arm64.dmg -nobrowse -mountpoint ...`
   returned `/dev/disk5` and exposed `Kitty.app` plus an `Applications` symlink.
3. `cp -R <mount>/Kitty.app /Applications/Kitty.app` (no pre-existing install was
   overwritten), `xattr -dr com.apple.quarantine`, then
   `codesign -v /Applications/Kitty.app` — clean.
4. `open -n -a /Applications/Kitty.app --args --user-data-dir=<isolated profile>` —
   exit 0; `pgrep -fl` showed the main process (PID 51691) and its GPU, network and
   renderer helpers running from `/Applications/Kitty.app`.
5. Made that window frontmost with `osascript` and captured the screen with
   `screencapture -x`:
   `desktop/docs/screenshots/dmg/studio-home-ready-arm64.png`
   (2880x1800 PNG, SHA-256 `1b28bf28271b02248677c7f5fe21684ed411a3416ef5d8a5fc6b4479c997fd26`).
   It shows the Studio home with **Runtime ready**, **Python 3.14.7 · Kitty Python
   environment**, **Kiri: ready · 20 in listing** and **Registry online** — i.e. the
   installed app launches and detects the bundled repo plus Python.
6. Cleanup: quit only the two Kitty instances launched for this check (PIDs 51691 and
   54590), detached `/dev/disk5`, left the unrelated worker's PID 86651 untouched.
   `/Applications/Kitty.app` was left installed.

## Checks

| Check | Command | Result |
| --- | --- | --- |
| Desktop | `npm --prefix desktop test` | 418 tests, 413 pass, 5 skip, 0 fail |
| SDK | `npm --prefix sdk test` | 22 tests, 22 pass, 0 fail |
| Python | `.venv/bin/python -m pytest -q tests --ignore=tests/url-source/test_url_source.py --ignore=tests/url-swarm` | 293 passed, 11 subtests passed |

The Python venv was created at the repo root with `python3 -m venv .venv` and
`pip install -e . pytest` (so jsonschema is present). `npm --prefix sdk ci &&
npm --prefix sdk run build` was required before the desktop suite — without the built
SDK the desktop tests fail on a missing `yaml` package, as CI already notes.

## Release asset

- Uploaded with `gh release upload v0.2.0 desktop/dist/Kitty-0.2.0-arm64.dmg -R
  EnzoVezzaro/game-composer`.
- Release: https://github.com/EnzoVezzaro/game-composer/releases/tag/v0.2.0
- Live asset URL: https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/Kitty-0.2.0-arm64.dmg
- GitHub asset id `808662341`, name `Kitty-0.2.0-arm64.dmg`, state `uploaded`, size
  `121035047`, digest `sha256:c15f3c326d007952b236f339e9b0f671d3fcb23da826a17c11c27d458eb67faa`
  (matches the local build).
- Liveness verified by `gh api repos/EnzoVezzaro/game-composer/releases/assets/808662341
  -H 'Accept: application/octet-stream'`: full 121,035,047 bytes downloaded and the
  SHA-256 matched the local artifact.
- Caveat: this repository is **private**, so an anonymous `curl` to the
  `browserDownloadUrl` (and to the repo web page) returns 404 without a browser
  session. That is an access restriction, not a missing asset; the authenticated API
  confirms the asset is live. No auth values are recorded here.

## Documentation

`README.md`, `docs/INSTALL.md`, `landing/index.html` and `landing/COPY.md` now mark the
macOS arm64 asset as available on v0.2.0 using the real release URL; the Linux rows stay
"coming with v0.2.0 assets" because those builds are not part of this item. The stale
TODO in `docs/INSTALL.md` was removed.

## Not done / left

- No branch push, no merge to main, no Vercel deploy, no other release touched.
- Linux AppImage/deb assets are not built or attached here (separate item).
- The installed `/Applications/Kitty.app` and `~/.kitty/python` remain on this machine
  as the result of the install/launch verification.

---

# Item 213 — Linux installer (AppImage + .deb, x64/arm64)

Source: local branch `ceo/gc-linux-installer-hy4`, revision `a710b81` (local
`main`). No push, merge, deploy or release upload was performed.

## Environment and boundary

- Development host: macOS 25.6.0, arm64 (Apple M2). `appimagetool`, `dpkg-deb`,
  Electron Linux binaries and X11 do not run natively on this host.
- Real Linux is reachable through the Kiri Docker endpoint:
  `docker --context kiri info --format '{{.ServerVersion}} / {{.Architecture}} / {{.OSType}}'`
  returned `27.5.1 / aarch64 / linux`. `linux/arm64` runs natively;
  `linux/amd64` runs through binfmt/QEMU. Both were confirmed with
  `docker --context kiri run --rm --platform linux/<arch> alpine:3.20 uname -a`
  (reported `aarch64` and `x86_64` respectively).
- Release boundary: `gh release view v0.2.0 -R EnzoVezzaro/game-composer --json assets`
  returned `{"assets":[]}`. Uploading these files is an external write that
  needs a fresh owner yes. No upload was attempted.

## Build path

`scripts/linux/build.sh arm64|x64` builds `scripts/linux/Dockerfile`, mounts
this checkout read-only at `/src`, and runs `scripts/linux/build-inner.sh`.
The inner script stages the desktop shell, rebuilds `sdk/dist` from the same
revision, copies the `gamecomposer` Python core, `specs`, `templates` and
virtual-controller service into Electron's `resources/`, then runs
`electron-builder@26.18.0` with `scripts/linux/electron-builder.yml`
(Electron `38.8.6`, `--publish never`). Artifacts are in `.linux-build/out/`.

Errors encountered and fixed, with their output:

1. Worktree `.git` file points at a macOS-only path inside the container:
   `fatal: not a git repository: /Users/mac/Desktop/Github/game-composer/.git/worktrees/gc-linux-installer-hy4`.
   Fixed by passing `REPO_REV` from the host.
2. `publish: never` in the YAML config was read as a provider name:
   `Cannot find module for publisher "never"`. Fixed by using only the CLI flag.
3. `.deb` build stopped with `Please specify project homepage`. Fixed by adding
   `homepage` and `author` to the staged manifest.
4. The first launch check failed with `error while loading shared libraries:
   libz.so` (missing dev symlink) and `fuse: device not found`. Fixed by adding
   `zlib1g-dev` to the verification image and using
   `--appimage-extract-and-run` in the VM, which has no `/dev/fuse`.
5. The first `.deb` check accidentally executed an executable shared library
   from `/opt/Kitty`; the fixed script uses the package's `/usr/bin/` entry.

## Test suites (repo root, macOS host)

| Suite | Command | Result |
| --- | --- | --- |
| Python core | `.venv/bin/python -m pytest -q tests --ignore=tests/url-source/test_url_source.py --ignore=tests/url-swarm` | 293 passed, 11 subtests passed |
| SDK | `npm --prefix sdk test` | 22 passed |
| Desktop | `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm --prefix desktop ci`, `npm --prefix desktop run check`, `npm --prefix desktop test` | 406 passed |

Python venv: `python3 -m venv .venv` then `pip install -e . pytest jsonschema`
(Python 3.14.7, PyYAML 6.0.4, jsonschema 4.26.0).

## Artifacts, hashes and type checks

Built from `a710b81` on 2026-11-29 (UTC), in `.linux-build/out/`.

| Asset | Size (bytes) | SHA-256 | `file(1)` |
| --- | --- | --- | --- |
| `Kitty-0.2.0-x86_64.AppImage` | 125671273 | `84e694c88b8abb2004fd9a604ddfd52b8d4d9cdb52267a1dbe09185d27d67696` | ELF 64-bit LSB executable, x86-64, dynamically linked |
| `kitty_0.2.0_amd64.deb` | 99449580 | `bbdc39c7ede95112dea05ffea662aee6d409cb77c4355ad2d235c31768c0e044` | Debian binary package (format 2.0), control.tar.xz, xz |
| `Kitty-0.2.0-arm64.AppImage` | 125897621 | `e54103e4b93c2faf33b5bcb70b547fd05c93ca01767f2ff0f11d4ae6f0b12416` | ELF 64-bit LSB executable, ARM aarch64, dynamically linked |
| `kitty_0.2.0_arm64.deb` | 94053928 | `429a442bf8fb96c38cfd2041e3c84aafcd8c1a965e27c9769e6c25de45b3e3ea` | Debian binary package (format 2.0), control.tar.xz, xz |

Raw output: `.linux-build/out/BUILD-INFO.arm64` and `BUILD-INFO.x64`.
These binaries are intentionally untracked (`.linux-build/` in `.gitignore`);
they remain in this worktree for the owner to attach after approval.

## Live Linux launch evidence

`scripts/linux/verify.sh arm64|x64` builds `scripts/linux/verify.Dockerfile`
(Debian bookworm with X11/GTK/NSS, `libfuse2`, `zlib1g-dev`, Python 3.11 with
PyYAML/jsonschema, Xvfb and ImageMagick), installs the `.deb` with `apt-get`,
and launches each package under `Xvfb :99` for 25 seconds. Screenshots and logs
are in `docs/evidence/linux-installer/`.

- `appimage-arm64.png` / `deb-arm64.png` and `appimage-x64.png` /
  `deb-x64.png`: Kitty Studio home rendered on both architectures, top-right
  badge reads `Python 3.11.2 · PATH`, onboarding tour visible. Every log ends
  with `ALIVE` and `WINDOW_KITTY_SEEN`; `xwininfo` shows a named Kitty window.
  The `.deb` was installed with `apt-get install` before launch in each case.
- The `Kiri: unavailable` badge is expected: the verification containers have
  no Kiri CLI. This proves GUI startup and the bundled Python core, not sandbox
  launch, emulator input, audio, saves or playability (see
  `docs/PLATFORM-MATRIX.md`). The app uses software WebGL under Xvfb; GPU
  warnings in the logs are environmental, not a UI failure.
- Boundary for the x64 AppImage runtime: QEMU's binfmt handler rejects its
  patched AppImage ELF header (`cannot execute binary file: Exec format error`)
  and the VM has no `/dev/fuse`. The verifier therefore locates the embedded
  squashfs (`hsqs` at offset 188392), extracts it, and launches the identical
  Electron payload from `/tmp/kitty-appimage/game-composer-desktop-shell`;
  `appimage-x64.txt` records the offset and this limitation. The arm64 AppImage
  was launched through its own runtime with `--appimage-extract-and-run`. The
  standard AppImage runtime itself is not claimed as verified on a native
  x86_64 host from this macOS dev host.

## Documentation links prepared

Applied in this worktree, with statuses left as "coming with v0.2.0 assets"
because nothing is uploaded yet:

- `README.md`: added Linux arm64 AppImage and arm64 `.deb` rows to the Get Kitty
  table (alongside the existing x86_64 AppImage and amd64 `.deb` rows).
- `docs/INSTALL.md`: added the same two arm64 rows, Linux run/install commands,
  the host Python/Kiri requirement, and a link to `docs/LINUX-PACKAGING.md`.
  The CEO TODO now refers to five pending assets.
- `landing/index.html`: added both arm64 links to the desktop install line.
- `docs/LINUX-PACKAGING.md`: reproducible build, verification and boundary docs.

Exact next action after owner approval: upload the four files above to the
v0.2.0 release, then change the five "coming with v0.2.0 assets" statuses to
live download links and delete the CEO TODO comment in `docs/INSTALL.md`.
# Integrated worker reports (CEO, 2026-11-29)



---

# Integrated worker reports (CEO, 2026-11-29)

# Integrated worker reports (CEO, 2026-11-29)

# Item 212 — registry wiring (hy4 handoff)

Worktree: `gc-registry-hy4`, branch `ceo/gc-registry-hy4`, based on local `main` = `a710b81`.
Committed locally only; nothing was pushed, merged, deployed or written outside this worktree.

## Verified registry pin (fetched read-only from GitHub)

- Tag `2026.11.29` is an annotated tag object `c5b17ab29e71a309ba056add74c165fec8e20088`
  pointing at commit **`ecdb90a49a0a7e5115421c53731a61543dde1f9a`**.
- `index.json` fetched from
  `https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/ecdb90a49a0a7e5115421c53731a61543dde1f9a/index.json`
  is **158,321 bytes** with SHA-256
  **`75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830`**
  (matches the CEO's `75f02abd…` prefix).
- `version` = `2026.11.29`; entry counts: **10 templates / 15 consoles / 38 games / 14 controllers**
  (77 public entries; the client adds 6 local N64 entries for a merged catalog of 83).

Commands used to verify, with results:

```sh
curl -sS https://api.github.com/repos/EnzoVezzaro/game-composer-registry/git/ref/tags/2026.11.29
# -> tag object c5b17ab29e71a309ba056add74c165fec8e20088

curl -sS https://api.github.com/repos/EnzoVezzaro/game-composer-registry/git/tags/c5b17ab29e71a309ba056add74c165fec8e20088
# -> object.sha ecdb90a49a0a7e5115421c53731a61543dde1f9a (type commit)

curl -sS https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/ecdb90a49a0a7e5115421c53731a61543dde1f9a/index.json -o index.json
wc -c index.json && shasum -a 256 index.json
# -> 158321
# -> 75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830
```

## Changes made in this repo

- `gamecomposer/registry.py` — `REGISTRY_COMMIT = "ecdb90a49a0a7e5115421c53731a61543dde1f9a"`
  (tag `2026.11.29`) and `REGISTRY_INDEX_SHA256 = "75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830"`.
  `DEFAULT_INDEX_URL` and the client's SHA check derive from these automatically.
- `docs/REGISTRY.md` — same commit/tag/SHA, stale `TODO(registry-sha)` removed, counts already matched
  (10/15/38/14); a note points to this report for the fresh live check and marks the `.log` files as
  historical evidence from the `v1.0.0` pin.
- `README.md`, `landing/index.html` — removed stale `TODO(registry-sha)` comments; the published counts
  (10 templates / 15 consoles / 38 games / 14 controllers) already matched the verified index.
- `gamecomposer/catalog_seed.py` — docstring now describes the new registry instead of the old 2/2/3 snapshot.
- `docs/REGISTRY-EXPANSION.md`, `HANDOFF-174.md` — added notes that their `fddd40bd…` values are the
  historical snapshot and that item 212 advanced the pin; no historical evidence was rewritten.

No hardcoded pin existed in the SDK or desktop to change: `sdk/src/registry.ts` exposes
`registryIndexUrl(commit, repo?)` which takes the commit as a parameter, and the desktop settings view
derives the displayed pinned version from the 40-hex commit in the detected index URL. Both remain
consistent with the new pin and were verified by their suites.

## Verification commands and results (all green)

Environment: Python 3.14.7 venv at `.venv` with `PyYAML 6.0.4`, `jsonschema 4.26.0`, `pytest 9.2.0`;
Node v22.23.4 / npm 10.9.9, dependencies installed with `npm ci` from the committed lockfiles.

```sh
python3 -m venv .venv
.venv/bin/pip install 'PyYAML>=6,<7' 'jsonschema>=4.18,<5' pytest
.venv/bin/pip install -e .

.venv/bin/python -m pytest -q --ignore=tests/url-source/test_url_source.py
# -> 293 passed, 11 subtests passed in 26.99s; exit 0

.venv/bin/python tests/url-source/test_url_source.py
# -> --- result: 12/12 checks passed ---; exit 0
#    (standalone script; calls sys.exit, so excluded from pytest collection)

.venv/bin/python -m pytest -q tests/registry
# -> 98 passed; exit 0

npm --prefix sdk ci && npm --prefix sdk test
# -> # tests 22 / # pass 22 / # fail 0; exit 0

npm --prefix desktop ci && npm --prefix desktop test
# -> # tests 406 / # pass 406 / # fail 0; exit 0
```

CLI checks against the live pinned index (warm cache in a temporary `GAMECOMPOSER_CACHE_DIR`):

```sh
GAMECOMPOSER_CACHE_DIR=<tmp> .venv/bin/kitty registry ls --json
# -> state=online, version=2026.11.29, count=83,
#    url=https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/ecdb90a49a0a7e5115421c53731a61543dde1f9a/index.json

GAMECOMPOSER_CACHE_DIR=<tmp> .venv/bin/kitty registry ls --kind console --json
# -> count=16 (15 public consoles + built-in gopher64-n64)

GAMECOMPOSER_CACHE_DIR=<tmp> .venv/bin/kitty registry platforms
# -> platform table renders (a2600 1/3/4/0, gb 2/10/4/0, ...)
```

Offline fallback: with the cache warm, a fetcher raising `RegistryUnavailable` and `catalog(refresh=True)`
returned `state="offline"`, message `Offline, showing cached catalog`, version `2026.11.29`, 83 entries —
i.e. the cached index was reused as designed. No regressions were found; no fixes to the client were needed.

## Left

Nothing outstanding. The registry repo work was already done and pushed by the other worker; this repo is
pinned to it, all suites are green, and the change is committed locally with no push.

---

# Item 211 — Kitty macOS release build report

Date: 2026-11-29
Worktree: `/Users/mac/orca/workspaces/game-composer/gc-dmg-hy4`
Branch: `ceo/gc-dmg-hy4` (local commit only — nothing pushed)
Base: `main` at `a710b81` (integrated `main`; `origin/main` left at `66baed2`)

## Build

Built from this worktree with:

```sh
npm --prefix desktop run dist:mac
# = npm --prefix ../sdk run build && electron-builder --mac dmg --arm64 --publish never
```

electron-builder 26.18.1, Electron 38.8.6, macOS 26.6.2 (arm64).

- Artifact: `desktop/dist/Kitty-0.2.0-arm64.dmg`
- Size: 121,035,047 bytes (115 MiB)
- SHA-256: `c15f3c326d007952b236f339e9b0f671d3fcb23da826a17c11c27d458eb67faa`
- `hdiutil imageinfo`: `UDZO` read-only compressed image, GUID partition scheme
- `codesign -dv --verbose=4 desktop/dist/mac-arm64/Kitty.app`: ad-hoc signature,
  identifier `dev.kitty.gamecomposer`, thin arm64 Mach-O
- Bundled `Contents/Resources/repo/` contains `gamecomposer/`, `templates/`,
  `specs/game-compose.schema.json`, `sdk/dist/`, `sdk/node_modules/yaml/`,
  `desktop/virtual-controller/`, `registry-staging/`, `examples/`,
  `tests/catalog_seed/assets/` and `LICENSE` — every path the app reads at runtime.

## Salvaged WIP

From `/Users/mac/orca/workspaces/game-composer/gc-dmg` (not copied wholesale):

- `desktop/src/bundle-paths.cjs` + `desktop/test/bundle-paths.test.cjs` — resolve the
  repository root from `process.resourcesPath/repo` when packaged, from the checkout
  otherwise; the test also guards the electron-builder `extraResources` list. Its
  expected specs path was corrected to the actual bundled
  `repo/specs/game-compose.schema.json`.
- `desktop/src/python-locator.cjs` + its test — packaged-aware candidate order
  (`~/.kitty/python`, PATH, Homebrew), Python 3.10+ gate, dependency-only install
  command that never writes into the read-only bundle.
- Two one-line changes in `desktop/src/app.cjs` / `desktop/src/main.cjs` wiring the
  above into boot and `runtime:check`.
- `desktop/package.json` build config, `productName: Kitty`, and `dist:mac`.
- The ~4,200-line WIP `package-lock.json` diff was **not** adopted; the lock file was
  regenerated with `npm --prefix desktop install` against the reviewed `package.json`.

## Install and launch verification

1. `python3 -m venv "$HOME/.kitty/python"` and installed `PyYAML>=6,<7` and
   `jsonschema>=4.18,<5` there (PyYAML 6.0.4, jsonschema 4.26.0). This is the runtime
   the packaged locator expects; the bundle itself stays read-only.
2. `hdiutil attach desktop/dist/Kitty-0.2.0-arm64.dmg -nobrowse -mountpoint ...`
   returned `/dev/disk5` and exposed `Kitty.app` plus an `Applications` symlink.
3. `cp -R <mount>/Kitty.app /Applications/Kitty.app` (no pre-existing install was
   overwritten), `xattr -dr com.apple.quarantine`, then
   `codesign -v /Applications/Kitty.app` — clean.
4. `open -n -a /Applications/Kitty.app --args --user-data-dir=<isolated profile>` —
   exit 0; `pgrep -fl` showed the main process (PID 51691) and its GPU, network and
   renderer helpers running from `/Applications/Kitty.app`.
5. Made that window frontmost with `osascript` and captured the screen with
   `screencapture -x`:
   `desktop/docs/screenshots/dmg/studio-home-ready-arm64.png`
   (2880x1800 PNG, SHA-256 `1b28bf28271b02248677c7f5fe21684ed411a3416ef5d8a5fc6b4479c997fd26`).
   It shows the Studio home with **Runtime ready**, **Python 3.14.7 · Kitty Python
   environment**, **Kiri: ready · 20 in listing** and **Registry online** — i.e. the
   installed app launches and detects the bundled repo plus Python.
6. Cleanup: quit only the two Kitty instances launched for this check (PIDs 51691 and
   54590), detached `/dev/disk5`, left the unrelated worker's PID 86651 untouched.
   `/Applications/Kitty.app` was left installed.

## Checks

| Check | Command | Result |
| --- | --- | --- |
| Desktop | `npm --prefix desktop test` | 418 tests, 413 pass, 5 skip, 0 fail |
| SDK | `npm --prefix sdk test` | 22 tests, 22 pass, 0 fail |
| Python | `.venv/bin/python -m pytest -q tests --ignore=tests/url-source/test_url_source.py --ignore=tests/url-swarm` | 293 passed, 11 subtests passed |

The Python venv was created at the repo root with `python3 -m venv .venv` and
`pip install -e . pytest` (so jsonschema is present). `npm --prefix sdk ci &&
npm --prefix sdk run build` was required before the desktop suite — without the built
SDK the desktop tests fail on a missing `yaml` package, as CI already notes.

## Release asset

- Uploaded with `gh release upload v0.2.0 desktop/dist/Kitty-0.2.0-arm64.dmg -R
  EnzoVezzaro/game-composer`.
- Release: https://github.com/EnzoVezzaro/game-composer/releases/tag/v0.2.0
- Live asset URL: https://github.com/EnzoVezzaro/game-composer/releases/download/v0.2.0/Kitty-0.2.0-arm64.dmg
- GitHub asset id `808662341`, name `Kitty-0.2.0-arm64.dmg`, state `uploaded`, size
  `121035047`, digest `sha256:c15f3c326d007952b236f339e9b0f671d3fcb23da826a17c11c27d458eb67faa`
  (matches the local build).
- Liveness verified by `gh api repos/EnzoVezzaro/game-composer/releases/assets/808662341
  -H 'Accept: application/octet-stream'`: full 121,035,047 bytes downloaded and the
  SHA-256 matched the local artifact.
- Caveat: this repository is **private**, so an anonymous `curl` to the
  `browserDownloadUrl` (and to the repo web page) returns 404 without a browser
  session. That is an access restriction, not a missing asset; the authenticated API
  confirms the asset is live. No auth values are recorded here.

## Documentation

`README.md`, `docs/INSTALL.md`, `landing/index.html` and `landing/COPY.md` now mark the
macOS arm64 asset as available on v0.2.0 using the real release URL; the Linux rows stay
"coming with v0.2.0 assets" because those builds are not part of this item. The stale
TODO in `docs/INSTALL.md` was removed.

## Not done / left

- No branch push, no merge to main, no Vercel deploy, no other release touched.
- Linux AppImage/deb assets are not built or attached here (separate item).
- The installed `/Applications/Kitty.app` and `~/.kitty/python` remain on this machine
  as the result of the install/launch verification.

---

# Item 213 — Linux installer (AppImage + .deb, x64/arm64)

Source: local branch `ceo/gc-linux-installer-hy4`, revision `a710b81` (local
`main`). No push, merge, deploy or release upload was performed.

## Environment and boundary

- Development host: macOS 25.6.0, arm64 (Apple M2). `appimagetool`, `dpkg-deb`,
  Electron Linux binaries and X11 do not run natively on this host.
- Real Linux is reachable through the Kiri Docker endpoint:
  `docker --context kiri info --format '{{.ServerVersion}} / {{.Architecture}} / {{.OSType}}'`
  returned `27.5.1 / aarch64 / linux`. `linux/arm64` runs natively;
  `linux/amd64` runs through binfmt/QEMU. Both were confirmed with
  `docker --context kiri run --rm --platform linux/<arch> alpine:3.20 uname -a`
  (reported `aarch64` and `x86_64` respectively).
- Release boundary: `gh release view v0.2.0 -R EnzoVezzaro/game-composer --json assets`
  returned `{"assets":[]}`. Uploading these files is an external write that
  needs a fresh owner yes. No upload was attempted.

## Build path

`scripts/linux/build.sh arm64|x64` builds `scripts/linux/Dockerfile`, mounts
this checkout read-only at `/src`, and runs `scripts/linux/build-inner.sh`.
The inner script stages the desktop shell, rebuilds `sdk/dist` from the same
revision, copies the `gamecomposer` Python core, `specs`, `templates` and
virtual-controller service into Electron's `resources/`, then runs
`electron-builder@26.18.0` with `scripts/linux/electron-builder.yml`
(Electron `38.8.6`, `--publish never`). Artifacts are in `.linux-build/out/`.

Errors encountered and fixed, with their output:

1. Worktree `.git` file points at a macOS-only path inside the container:
   `fatal: not a git repository: /Users/mac/Desktop/Github/game-composer/.git/worktrees/gc-linux-installer-hy4`.
   Fixed by passing `REPO_REV` from the host.
2. `publish: never` in the YAML config was read as a provider name:
   `Cannot find module for publisher "never"`. Fixed by using only the CLI flag.
3. `.deb` build stopped with `Please specify project homepage`. Fixed by adding
   `homepage` and `author` to the staged manifest.
4. The first launch check failed with `error while loading shared libraries:
   libz.so` (missing dev symlink) and `fuse: device not found`. Fixed by adding
   `zlib1g-dev` to the verification image and using
   `--appimage-extract-and-run` in the VM, which has no `/dev/fuse`.
5. The first `.deb` check accidentally executed an executable shared library
   from `/opt/Kitty`; the fixed script uses the package's `/usr/bin/` entry.

## Test suites (repo root, macOS host)

| Suite | Command | Result |
| --- | --- | --- |
| Python core | `.venv/bin/python -m pytest -q tests --ignore=tests/url-source/test_url_source.py --ignore=tests/url-swarm` | 293 passed, 11 subtests passed |
| SDK | `npm --prefix sdk test` | 22 passed |
| Desktop | `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm --prefix desktop ci`, `npm --prefix desktop run check`, `npm --prefix desktop test` | 406 passed |

Python venv: `python3 -m venv .venv` then `pip install -e . pytest jsonschema`
(Python 3.14.7, PyYAML 6.0.4, jsonschema 4.26.0).

## Artifacts, hashes and type checks

Built from `a710b81` on 2026-11-29 (UTC), in `.linux-build/out/`.

| Asset | Size (bytes) | SHA-256 | `file(1)` |
| --- | --- | --- | --- |
| `Kitty-0.2.0-x86_64.AppImage` | 125671273 | `84e694c88b8abb2004fd9a604ddfd52b8d4d9cdb52267a1dbe09185d27d67696` | ELF 64-bit LSB executable, x86-64, dynamically linked |
| `kitty_0.2.0_amd64.deb` | 99449580 | `bbdc39c7ede95112dea05ffea662aee6d409cb77c4355ad2d235c31768c0e044` | Debian binary package (format 2.0), control.tar.xz, xz |
| `Kitty-0.2.0-arm64.AppImage` | 125897621 | `e54103e4b93c2faf33b5bcb70b547fd05c93ca01767f2ff0f11d4ae6f0b12416` | ELF 64-bit LSB executable, ARM aarch64, dynamically linked |
| `kitty_0.2.0_arm64.deb` | 94053928 | `429a442bf8fb96c38cfd2041e3c84aafcd8c1a965e27c9769e6c25de45b3e3ea` | Debian binary package (format 2.0), control.tar.xz, xz |

Raw output: `.linux-build/out/BUILD-INFO.arm64` and `BUILD-INFO.x64`.
These binaries are intentionally untracked (`.linux-build/` in `.gitignore`);
they remain in this worktree for the owner to attach after approval.

## Live Linux launch evidence

`scripts/linux/verify.sh arm64|x64` builds `scripts/linux/verify.Dockerfile`
(Debian bookworm with X11/GTK/NSS, `libfuse2`, `zlib1g-dev`, Python 3.11 with
PyYAML/jsonschema, Xvfb and ImageMagick), installs the `.deb` with `apt-get`,
and launches each package under `Xvfb :99` for 25 seconds. Screenshots and logs
are in `docs/evidence/linux-installer/`.

- `appimage-arm64.png` / `deb-arm64.png` and `appimage-x64.png` /
  `deb-x64.png`: Kitty Studio home rendered on both architectures, top-right
  badge reads `Python 3.11.2 · PATH`, onboarding tour visible. Every log ends
  with `ALIVE` and `WINDOW_KITTY_SEEN`; `xwininfo` shows a named Kitty window.
  The `.deb` was installed with `apt-get install` before launch in each case.
- The `Kiri: unavailable` badge is expected: the verification containers have
  no Kiri CLI. This proves GUI startup and the bundled Python core, not sandbox
  launch, emulator input, audio, saves or playability (see
  `docs/PLATFORM-MATRIX.md`). The app uses software WebGL under Xvfb; GPU
  warnings in the logs are environmental, not a UI failure.
- Boundary for the x64 AppImage runtime: QEMU's binfmt handler rejects its
  patched AppImage ELF header (`cannot execute binary file: Exec format error`)
  and the VM has no `/dev/fuse`. The verifier therefore locates the embedded
  squashfs (`hsqs` at offset 188392), extracts it, and launches the identical
  Electron payload from `/tmp/kitty-appimage/game-composer-desktop-shell`;
  `appimage-x64.txt` records the offset and this limitation. The arm64 AppImage
  was launched through its own runtime with `--appimage-extract-and-run`. The
  standard AppImage runtime itself is not claimed as verified on a native
  x86_64 host from this macOS dev host.

## Documentation links prepared

Applied in this worktree, with statuses left as "coming with v0.2.0 assets"
because nothing is uploaded yet:

- `README.md`: added Linux arm64 AppImage and arm64 `.deb` rows to the Get Kitty
  table (alongside the existing x86_64 AppImage and amd64 `.deb` rows).
- `docs/INSTALL.md`: added the same two arm64 rows, Linux run/install commands,
  the host Python/Kiri requirement, and a link to `docs/LINUX-PACKAGING.md`.
  The CEO TODO now refers to five pending assets.
- `landing/index.html`: added both arm64 links to the desktop install line.
- `docs/LINUX-PACKAGING.md`: reproducible build, verification and boundary docs.

Exact next action after owner approval: upload the four files above to the
v0.2.0 release, then change the five "coming with v0.2.0 assets" statuses to
live download links and delete the CEO TODO comment in `docs/INSTALL.md`.

# Item 221 — refresh the macOS app so the installed build can use the current registry pin

Worktree: `/Users/mac/orca/workspaces/game-composer/gc-registry-dmg-refresh`
Branch: `ceo/gc-registry-dmg-refresh`, based on local `main` = `02afad7`
(`02afad73ffa47654c61d4adbfd191dc76c470b0e`). Local commit only — **nothing
pushed, merged, deployed, or uploaded**. Source pin values were not edited.

## Fresh arm64 build

Built with the Item 211 recipe (`gc-dmg-hy4/REPORT.md`, read only):

```sh
npm --prefix desktop run dist:mac
# = npm --prefix ../sdk run build && electron-builder --mac dmg --arm64 --publish never
```

electron-builder 26.18.1, Electron 38.8.6, `os=25.6.0` as reported by
electron-builder, ad-hoc signed. `node_modules` were copied from the reviewed
`gc-dmg-hy4` worktree (identical `package.json` / `package-lock.json`) instead
of being re-downloaded.

- **New DMG** (exact path for the owner):
  `/Users/mac/orca/workspaces/game-composer/gc-registry-dmg-refresh/desktop/dist/Kitty-0.2.0-arm64.dmg`
- Size: **124,497,408 bytes** (118.7 MiB)
- SHA-256: **`ec1e29bbc56e30e7c028cbc21bf09f16263aef3597dba70eee4f8f8e32672b23`**
- `hdiutil imageinfo`: `UDZO`, GUID partition scheme (read-only compressed)
- `codesign -dv`: identifier `dev.kitty.gamecomposer`, ad-hoc, thin arm64 Mach-O

## Pin verified from the built DMG, not the checkout

Mounted read-only at a temporary mountpoint (`/dev/disk4`, see
`desktop/docs/screenshots/dmg-refresh/hdiutil-attach.log`):

```sh
grep -n 'REGISTRY_COMMIT\|REGISTRY_INDEX_SHA256' \
  <mount>/Kitty.app/Contents/Resources/repo/gamecomposer/registry.py
# 27: REGISTRY_COMMIT = "ecdb90a49a0a7e5115421c53731a61543dde1f9a"  # tag 2026.11.29
# 28: REGISTRY_INDEX_SHA256 = "75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830"
```

Bundled `registry.py` SHA-256:
`6207050f3ee24b9a93e8ab46488fac3a1a8003dc4a8aef43b5bdbc6d52d194d5`.

Read-only network check of the pinned index (saved as
`desktop/docs/screenshots/dmg-refresh/registry-index-pinned.json`):
158,321 bytes, SHA-256
`75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830`,
77 public entries (10 templates / 15 consoles / 38 games / 14 controllers).
The bundled staging catalog adds 6 local entries, so the merged Discover
catalog is 83 (10 / 16 / 42 / 15).

## Install / launch verification (undoable, isolated)

1. Copied `Kitty.app` out of the mounted DMG to
   `/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/gc-dmg-refresh-verify/install/Kitty.app`,
   removed quarantine, `codesign -v` clean. The temporary mount is detached in
   cleanup and the temporary install/profile are deleted; `/Applications/Kitty.app`
   was never written to.
2. Launched that copied app directly with an isolated profile and
   `--remote-debugging-port=9238`, then drove the real renderer over CDP with
   Playwright using `desktop/scripts/verify-registry-dmg.cjs`. Harness output:
   `desktop/docs/screenshots/dmg-refresh/harness.log` and `verification.json`.
3. Observations (all assertions passed):
   - Home chip: **Runtime ready · Registry online**; runtime
     **Python 3.14.7 · Kitty Python environment** (the existing
     `~/.kitty/python` runtime; the bundle stays read-only).
   - Discover: **83 entries**, stat strip **10 Templates / 16 Consoles /
     42 Games / 15 Controllers**.
   - Platform filter `nes` → **28** cards.
   - Kind `game` + platform `nes` → **13** cards.
   - Search `NES keyboard first` → **1** card.
   - Detail preview for `NES URL homebrew` rendered a **1,353-character**
     read-only manifest (`pre.terminal`).
4. Honest caveat: `app-stderr.log` contains three `project:restore` errors for
   stale project paths from earlier sessions (other worktrees / scratch dirs).
   They are stale "recent project" entries in shared settings, not registry or
   launch failures; the app still reached `Registry online` and all Discover
   assertions passed. No container start/stop action was taken.

### Screenshots (captured from the app installed from the new DMG)

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `desktop/docs/screenshots/dmg-refresh/studio-home-ready.png` | 395,016 | `deafd87d9a90c8de3f9b6651e1d92a6900a5ba8a2d686b265f5d75bbb2b7debf` |
| `desktop/docs/screenshots/dmg-refresh/discover-all.png` | 244,837 | `b15b18e5dbdeb181bdc1b0ff834ed1deb549c0761d2f79b887d5f8597a8bd4bb` |
| `desktop/docs/screenshots/dmg-refresh/platform-nes.png` | 244,047 | `e86fa0f4ae008ddb78d473b9d3928f892be3f1a5622d1b4467313e2c312e430d` |
| `desktop/docs/screenshots/dmg-refresh/kind-game-nes.png` | 247,506 | `822c93db5b37fc9a9f95e2dcfa35b6eb20a80fc80e1a02cd8c815cf27678593c` |
| `desktop/docs/screenshots/dmg-refresh/search-filter.png` | 212,584 | `3450ab868678d7eb0c647db8c0ec5f5482503efcb383318948e9896a1e6de9cf` |
| `desktop/docs/screenshots/dmg-refresh/detail-preview.png` | 274,506 | `3acb1adf6c47f8a9921704c8f4b3a4e7f8004f0d78aa9f8d2d69d0cde81036c2` |

Logs: `harness.log`, `verification.json`, `hdiutil-attach.log`,
`app-stderr.log`, `desktop-test.log`, `python-registry-test.log` and
`python-all-test.log` in the same evidence directory.

## Checks

| Check | Command | Result |
| --- | --- | --- |
| Desktop | `npm --prefix desktop test` | 418 tests, 413 pass, 5 skip, 0 fail |
| Desktop syntax | `npm --prefix desktop run check` | pass |
| Python registry | `.venv/bin/python -m pytest -q tests/registry tests/registry-expansion` | 110 passed |
| Python full (as in Item 211) | `.venv/bin/python -m pytest -q tests --ignore=tests/url-source/test_url_source.py --ignore=tests/url-swarm` | 293 passed, 11 subtests passed |
| DMG verification harness | `node desktop/scripts/verify-registry-dmg.cjs …` | all assertions passed |

The Python venv is the gitignored repo-local `.venv` created with
`python3 -m venv .venv && .venv/bin/pip install -e . pytest`.

## Boundaries / left for the owner

- The new DMG is **not** uploaded to the v0.2.0 GitHub release; replacing a
  release asset is an external write that needs a fresh owner yes. No push,
  merge, or deploy.
- `/Applications/Kitty.app/Contents/Resources/repo/gamecomposer/registry.py`
  is verified **still on the old pin** (`fddd40bd…` / `2cbb974f…`, SHA-256
  `dcd2775796275db9b9233aa1d3ab1d83493e71f553cd5b1fb386e89a3999678e`).
  The owner decides whether to replace the installed app with the new DMG.
- The temporary DMG mount is detached and the isolated install/profile removed
  in cleanup; the DMG itself remains at the path above (`dist/` is gitignored,
  so it is not committed).

# Item 221 (correction) — version 0.2.1 DMG for the new release

The first build in this worktree was still `0.2.0`. Per the coordinator's
correction, the desktop package version is bumped and the DMG rebuilt so it
can serve as a **new release** artifact. Registry pin values were not touched.

## Version bump

- `desktop/package.json`: `version` `0.2.0` → **`0.2.1`**
- `desktop/package-lock.json`: the two root version fields
  (`version` at the top level and under `packages[""]`) → **`0.2.1`**;
  dependency versions untouched.
- `gamecomposer/registry.py` still pins `ecdb90a49a0a7e5115421c53731a61543dde1f9a`
  and `75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830`.

## Rebuild

Same verified recipe:

```sh
npm --prefix desktop run dist:mac
# = npm --prefix ../sdk run build && electron-builder --mac dmg --arm64 --publish never
```

electron-builder 26.18.1, Electron 38.8.6, `os=25.6.0`, ad-hoc signed.

- **New artifact** (exact path):
  `/Users/mac/orca/workspaces/game-composer/gc-registry-dmg-refresh/desktop/dist/Kitty-0.2.1-arm64.dmg`
- Size: **124,497,360 bytes**
- SHA-256: **`93217020ac8654334c866469925c826529e4a3f05a337954a27726087491776a`**
- `hdiutil imageinfo`: `UDZO`, GUID partition scheme
- Bundled `CFBundleShortVersionString`: **`0.2.1`**
- `codesign -dv`: `dev.kitty.gamecomposer`, ad-hoc, thin arm64 Mach-O

## Verification from the new DMG

Mounted read-only (`/dev/disk4`, see
`desktop/docs/screenshots/dmg-refresh-021/hdiutil-attach.log`). From the mounted
`Kitty.app/Contents/Resources/repo/gamecomposer/registry.py`:

```sh
27: REGISTRY_COMMIT = "ecdb90a49a0a7e5115421c53731a61543dde1f9a"  # tag 2026.11.29
28: REGISTRY_INDEX_SHA256 = "75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830"
```

Bundled `registry.py` SHA-256:
`6207050f3ee24b9a93e8ab46488fac3a1a8003dc4a8aef43b5bdbc6d52d194d5`
(identical to the 0.2.0 build).

Copied the app out of the DMG to
`/private/var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/opencode/gc-dmg-refresh-021-verify/install/Kitty.app`
(never `/Applications`), removed quarantine, `codesign -v` clean, launched with
an isolated profile and CDP port 9239, and drove the real renderer with
`desktop/scripts/verify-registry-dmg.cjs`. All assertions passed
(`harness.log`, `verification.json`):

- Home: **Runtime ready · Registry online**; runtime
  **Python 3.14.7 · Kitty Python environment**.
- Discover: **83 entries**, stats **10 Templates / 16 Consoles / 42 Games /
  15 Controllers**.
- Platform `nes` → **28**; kind `game` + platform `nes` → **13**;
  search `NES keyboard first` → **1**; detail `NES URL homebrew` rendered a
  **1,353-character** read-only manifest.
- `app-stderr.log` again shows only stale `project:restore` warnings for
  project paths from earlier sessions; no launch or registry failure.

Screenshot paths (captured from the 0.2.1 app installed from the new DMG):

| File | SHA-256 |
| --- | --- |
| `desktop/docs/screenshots/dmg-refresh-021/studio-home-ready.png` | `c5f5dc5fe494c0dc50587c69237297143d48c3c1f92499a9101dade90efddbc2` |
| `desktop/docs/screenshots/dmg-refresh-021/discover-all.png` | `b15b18e5dbdeb181bdc1b0ff834ed1deb549c0761d2f79b887d5f8597a8bd4bb` |
| `desktop/docs/screenshots/dmg-refresh-021/platform-nes.png` | `e86fa0f4ae008ddb78d473b9d3928f892be3f1a5622d1b4467313e2c312e430d` |
| `desktop/docs/screenshots/dmg-refresh-021/kind-game-nes.png` | `822c93db5b37fc9a9f95e2dcfa35b6eb20a80fc80e1a02cd8c815cf27678593c` |
| `desktop/docs/screenshots/dmg-refresh-021/search-filter.png` | `3450ab868678d7eb0c647db8c0ec5f5482503efcb383318948e9896a1e6de9cf` |
| `desktop/docs/screenshots/dmg-refresh-021/detail-preview.png` | `3acb1adf6c47f8a9921704c8f4b3a4e7f8004f0d78aa9f8d2d69d0cde81036c2` |

Logs: `harness.log`, `verification.json`, `hdiutil-attach.log`,
`app-stderr.log`, `desktop-test.log`, `python-registry-test.log` and
`python-all-test.log` in the same evidence directory.

## Checks after the bump

| Check | Command | Result |
| --- | --- | --- |
| Desktop | `npm --prefix desktop test` | 418 tests, 418 pass, 0 skip, 0 fail |
| Desktop syntax | `npm --prefix desktop run check` | pass |
| Python registry | `.venv/bin/python -m pytest -q tests/registry tests/registry-expansion` | 110 passed |
| Python full (as in Item 211) | `.venv/bin/python -m pytest -q tests --ignore=tests/url-source/test_url_source.py --ignore=tests/url-swarm` | 293 passed, 11 subtests passed |

The desktop suite now reports 418/418 with no skips because the repo-local
`.venv` exists in this worktree; the earlier run before the venv was created
had 413 pass / 5 skip.

## Boundaries / left for the owner

- The `0.2.1` DMG is **not** uploaded to any GitHub release. No push, merge or
  deploy. `/Applications/Kitty.app` still carries the old pin
  (`fddd40bd…` / `2cbb974f…`) and was never modified.
- The temporary mount is detached and the isolated install/profile removed;
  the artifact remains at the exact path above. `dist/` is gitignored, so the
  DMG itself is not committed — only the version bump, report, screenshots and
  logs are.
