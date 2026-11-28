# HANDOFF: item 175, macOS menu bar insight (Tray)

## Goal and owner requirements

Owner (item 175): "We also need to integrate an icon in the Mac top bar to see an insight of the system."

Build an Electron `Tray` for the Game Composer desktop app:
- Monochrome template icon (`*Template.png`, 16/32 px) from the fox-in-a-crate mark. A badge/title shows the running sandbox count. A warning state appears when Kiri is unreachable or a sandbox is in error.
- Menu contents:
  - Engine: Kiri reachable or not, version, host CPU and memory.
  - Running sandboxes: name, template/console, status, uptime, CPU, memory, URL. Each has a submenu: Open player, Show in app, Logs, Stop, Down.
  - Totals: running/stopped/error counts and the last 3 errors with their times.
  - Actions: Open Game Composer, New sandbox… (opens the app's create flow), Refresh, Quit.
- Data must be real Kiri data. When a value is unknown, show "n/a". Never show "running" without a real status.
- The tray keeps working with the main window closed: the app stays alive in the macOS menu bar. Windows/Linux where supported.
- A "Show in menu bar" preference, persisted in settings.

## Branch / base

- Worktree: `/Users/mac/orca/workspaces/game-composer/gc-tray-175`
- Branch: `EnzoVezzaro/gc-tray-175` (local only; never push or merge, the CEO merges)
- Base: `origin/main` @ `161322c`
- Feature commit: `151a70d` feat(desktop): menu bar insight tray with real Kiri data (175, unwired)
- This handoff file is committed on top of it (see `git log -1`).

## Done and verified (phase 1: new files only, not wired)

| File | Role |
|---|---|
| `desktop/src/insight.cjs` | Read-only Kiri collector. Runs `kiri version --format {{json .Server}}`, `info`, `ps -a --no-trunc --filter label=gamecomposer.managed=true --format {{json .}}`, `container inspect --format json <ids>` and `stats --no-stream <running ids>`. Returns a frozen snapshot `{at, engine, host, sandboxes[], totals, sandboxMemoryBytes, recentErrors}`. Also has `stop(id)`, `down(id)` (stop + rm) and `logs(id)`, each for one full container id (validated hex). `GAMECOMPOSER_KIRI` overrides the binary path. |
| `desktop/src/tray-menu.cjs` | Pure presentation: `trayState(snapshot)` (title/warning/tooltip), `buildMenuTemplate(snapshot, actions, {actionError})`, `describeTemplate` for snapshot tests, and formatters. |
| `desktop/src/tray.cjs` | `createTrayController({Tray, Menu, nativeImage, insight, actions, platform, timers, onError})` → `start/stop/refresh/openMenu/setEnabled/isRunning/getSnapshot`. Polls every 5 s, or every 2 s while the menu is open. On darwin/win32 it pops the menu up on click after a refresh; on linux it uses `setContextMenu`. Action errors appear in "Recent errors". |
| `desktop/src/settings.cjs` | `createSettingsStore({directory})`, with an atomic write to `settings.json`. The schema is `{showInMenuBar: boolean}` (default true). |
| `desktop/assets/brand/tray/` | `tray-template.svg` and `tray-warning-template.svg` (black only), plus `trayTemplate.png`, `trayTemplate@2x.png`, `trayWarningTemplate.png` and `trayWarningTemplate@2x.png`. Rebuild commands are in `assets/brand/README.md`. |
| `desktop/scripts/tray-preview.cjs` | A standalone Electron entry that shows only the tray, with real Kiri data. |
| `desktop/test/insight.test.cjs`, `desktop/test/tray.test.cjs`, `desktop/test/helpers/kiri-fixture.cjs` | Unit tests: mocked Kiri output, menu template snapshot, badge and warning logic, timer cleanup, refresh after stop, deduplication, single-sandbox Stop, Linux path, icon format, settings. |
| `desktop/docs/tray-175.md` | Design notes. |
| `desktop/docs/screenshots/175/` | `real-light-menubar-menu.png` (real Kiri), `SIMULATED-kiri-unreachable-menu.png`, `real-menubar-badge.png`. |

Checks run on `151a70d` (2026-11-28):
- `cd desktop && npm ci && npm test`: 110 tests, 110 pass, 0 fail. `npm run check`: ok.
- `cd sdk && npm ci && npm test`: 17/17 pass. The desktop tests also need `sdk/dist`, which this step builds.
- `python3 -m venv .venv && .venv/bin/pip install pytest jsonschema pyyaml && .venv/bin/python -m pytest tests --ignore=tests/url-source/test_url_source.py -q`: 98 passed, 11 subtests. `.venv` is gitignored. System python3 lacks jsonschema.
- `git diff --check`: clean.
- Real run: `cd desktop && npx electron scripts/tray-preview.cjs` against live Kiri 0.2.2 showed the icon (tinted by macOS), the badge with the real running count, and the menu with real sandboxes, uptime, CPU and memory. Host CPU matched `top`. The unreachable state was simulated with `GAMECOMPOSER_KIRI=/nonexistent/kiri`.

## In progress

Nothing is half-done in the files. The next step is wiring, which is blocked until item 173 is merged. The CEO will send a message when it is.

## What is left, in order

1. When the CEO says 173 is merged: run `git fetch && git rebase origin/main`, then rerun all the checks.
2. Wire the tray with minimal edits:
   - In `desktop/src/app.cjs` (Electron boot) or `main.cjs`, after `app.whenReady()`:
     - Create `createSettingsStore({directory: app.getPath('userData')})`.
     - If `showInMenuBar` is set, create `createTrayController({Tray, Menu, nativeImage, insight: createInsight(), actions, onError})` and call `.start()`.
     - On `before-quit`, call `tray.stop()`.
   - Add an app-menu checkbox "Show in Menu Bar" that calls `settings.set({showInMenuBar})` and `tray.setEnabled(...)`.
   - Actions:
     - `openApp`: show or focus the window, recreating it if none exists.
     - `openPlayer`: `shell.openExternal(url)` (loopback only; reuse `isLoopbackUrl` from main.cjs).
     - `showInApp`, `showLogs`, `newSandbox`: focus the window, then `webContents.send('tray:navigate', {...})`. This needs a preload `onTrayNavigate` listener and a renderer handler. Coordinate with 174, which owns navigation and the wizard.
     - `stop`/`down`: prefer 173's per-instance lifecycle API, which respects `stopGraceSeconds` and dependents. If none exists, fall back to `insight.stop(id)` / `insight.down(id)` (single container id).
     - `quit`: `app.quit()`.
   - On macOS, closing the window already keeps the app alive (`window-all-closed` does not quit on darwin). Keep the Dock icon.
3. Add tests for the wiring (IPC channel names and the preload contract test, `test/preload-contract.test.cjs`).
4. Verify for real:
   - Launch the app with `cd desktop && npm start`.
   - Start 2 or more sandboxes yourself. Only touch containers you create, and do not restart the Kiri daemon.
   - Open the menu bar item and screenshot it.
   - Get a dark menu bar shot if possible. That needs a system appearance change; ask before changing it.
   - Show the warning state, labelled SIMULATED.
   - Show that Stop from the menu stops only that sandbox (check with `kiri ps`).
   - Clean up your containers.
5. Commit locally and report to the CEO: branch, SHAs, test counts, screenshot paths, anything unverified.

## Screenshot technique (macOS, no browser)

- The menu bar auto-hides over the full-screen Orca window. Region captures of the bar grab other app content, which is private, so do not commit those.
- Open the menu without moving the pointer:
  `osascript -e 'tell application "System Events" to tell (first process whose unix id is <ElectronPID>) to click menu bar item 1 of menu bar 2'`
- Then capture only the menu window: find its window id (layer 101, owner = your Electron pid) with a small Swift `CGWindowListCopyWindowInfo` script, then run `screencapture -x -o -l <id> out.png`.
- Close the menu with `osascript -e 'tell application "System Events" to key code 53'`.
- Status items are owned by "Control Center" (window name `Item-0`, layer 25). The newest one is ours.

## Known failing tests

None at `151a70d`. In a fresh worktree the desktop tests fail with `Cannot find package 'yaml'` until you run `cd sdk && npm ci && npm test` (that builds `sdk/dist`). This is a setup issue, not a code bug.

## Decisions and why

- Read Kiri directly from Node through the docker-compatible CLI, not through the Python bridge. The bridge works per project manifest, and the tray must list every managed instance across projects. This is the "small read-only API" the task allows.
- Classify exit codes 0, 137 and 143 as `stopped`, because `kiri stop` produces 143. Other exits, OOM kills, dead containers or a State.Error count as `error`.
- When a container has no `gamecomposer.name` label (created before 173), name it by its container name so duplicates stay distinguishable.
- Byte units are binary (1024), to match Kiri's `512MiB` limits. Host memory on macOS is labelled "(incl. cache)" because `os.freemem` counts cache as used.
- Native macOS menus cannot be redrawn while open, so the data refreshes right before the menu opens and on every poll. The badge updates live, and the menu shows "Updated HH:MM:SS".
- All tray code lives in new files, to avoid conflicts with 173 and 174.

## Coordination constraints

- Item 173 (gc-multi-173) edits `desktop/src/main.cjs`, `preload.cjs`, `renderer.js` and the runtime naming. Item 174 (gc-wizard-174) edits the registry, wizard and navigation in `desktop/src` after 173.
- Do not edit `main.cjs`, `preload.cjs`, `renderer.js` or `gamecomposer/runtime.py` until the CEO confirms 173 is merged.
- Only stop or remove containers you created. Other workers' sandboxes run on the same Kiri.
- Make local commits only: no push, PR or merge.

## Acceptance still to prove

- [ ] Wired in the app, and the tray keeps working with the window closed.
- [ ] Real screenshot with 2 or more of your own sandboxes running, plus the menu.
- [ ] Dark menu bar screenshot (if allowed).
- [ ] Warning icon screenshot (SIMULATED unreachable or a real error).
- [ ] Stop from the menu stops only that sandbox (with `kiri ps` before and after).
- [ ] "Show in menu bar" toggle persists across restarts.
- [ ] `desktop npm test` and `npm run check`, `pytest tests --ignore=tests/url-source/test_url_source.py`, `cd sdk && npm test` all green; `git diff --check` clean.
