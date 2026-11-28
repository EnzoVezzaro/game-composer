# Desktop UX/UI review (Opus)

- **Reviewed revision:** `main` at `526f5b2` (fix(desktop): wire onPhase progress events and allow 640px window width)
- **Files reviewed:** `desktop/src/index.html`, `renderer.js`, `styles.css`, `main.cjs`, `preload.cjs`, `python-api-bridge.cjs`, `desktop/test/*`, `desktop/README.md`, `desktop/docs/*`
- **Method:** I read the source and traced the click path from the renderer through the preload and IPC into the main process. I measured contrast for the main text and background color pairs. I did not launch Electron or take screenshots, so everything about layout comes from the CSS, not from a rendered window.
- **Scope:** read-only. I changed no source files and took no Kiri action. Line numbers refer to `526f5b2`.

Severity scale: **Critical** means the main task can't be completed. **High** means users are misled, or a dead end with no way out. **Medium** means friction or hierarchy problems. **Low** means polish.

## Summary

The window looks finished, but a user can't get a single lifecycle run to work in it. There is no control for opening a project. The one **Run lifecycle** button sends a request with no operation, so it always fails. Half of the screen is filled with permanent placeholders: the contract preview and the player. Most labels use internal names like "contract adapter", "SDK CONNECTION", "Adapter boundary ready" and "UNVERIFIED". They describe how the system is built, not what the user should do next. The visual base is in good shape: dark tokens, focus rings, a skip link, reduced-motion and forced-colors support. The fixes below are mostly about flow, wording and hierarchy, not a new look.

## Top 10 defects (ranked)

### 1. Critical: The Run button always fails because no operation is sent

- `desktop/src/renderer.js:322-324` calls `desktop.runLifecycle({ onPhase })` without an `operation`.
- `desktop/src/preload.cjs:8,15` forwards `{ operation: undefined, phases: true }`.
- `desktop/src/main.cjs:69-71` rejects it with `Unsupported lifecycle operation: undefined. Choose up, status, logs, stop, or down.`
- The user's first click always ends in red. The error tells them to "choose" an operation, but there is nothing to choose with. The renderer tests (`test/ui-ux.test.cjs:232,248`) replace `runLifecycle` with a mock, so this break is never tested.
- **Fix:** Replace the single button with explicit operation controls (see #6). Each control should call `desktop.runLifecycle({ operation: 'up', onPhase })` and so on. Add one test that loads `renderer.js` against the real `preload` request shape and checks that `operation` is in `LIFECYCLE_OPERATIONS`.

### 2. Critical: The first run is a dead end because nothing calls `openProject`

- `desktop/src/preload.cjs:5` exposes `openProject`, and `main.cjs:39-61` implements the native file picker and config validation. No code in `renderer.js` or `index.html` calls it.
- `main.cjs:72` requires a selected project before any run (`Open a valid gamecomposer.yml file first.`). The UI has no way to make that selection.
- The breadcrumb is hardcoded to `Untitled project` (`index.html:24`). The empty state says "Waiting for the contract adapter" (`index.html:47-48`), which describes the system's state, not a step the user can take.
- **Fix:** Make the empty state the first-run screen:
  - Heading: "Open a game project". Body: "Choose a `gamecomposer.yml` to inspect and run its services." Then a primary **Open project…** button that calls `openProject()`, and a secondary link to the showcase templates.
  - When it succeeds, show the project name (`config.name`) in the breadcrumb, render the parsed config in the preview pane in place of the fake comment lines (`index.html:53`), and only then enable the lifecycle controls.
  - When the user cancels (the call returns `null`), stay on the empty state without showing an error.

### 3. High: Error recovery is missing, and the typed error titles never reach the renderer

- `main.cjs:7-16` (`actionableError`) wraps every failure in a plain `new Error(...)`, which drops `error.code`. Electron's `ipcRenderer.invoke` then sends only the message, with an `Error invoking remote method 'lifecycle:run': Error: ` prefix in front of it.
- As a result, the `ERROR_TITLES` map (`renderer.js:21-34`) almost never matches. Users see the generic "Lifecycle could not run" title and a long message that includes the IPC prefix.
- The error panel (`index.html:75-79`) has no actions. There is no Retry, no Open project, and no way to copy the details. Focus goes back to the Run button (`renderer.js:329`), which will fail the same way again.
- **Fix:**
  - In `main.cjs`, return a serializable result such as `{ ok: false, code, title, message, hint }` instead of throwing, or encode the code in the message and parse it in the preload.
  - Remove the `Error invoking remote method` prefix in `preload.cjs` before passing the error on.
  - Add buttons to the error panel based on the error code:
    - `CONFIG_NOT_FOUND` / invalid manifest: **Open another project**.
    - `MODULE_UNAVAILABLE`: **Copy install command** (`python3 -m pip install -e .`).
    - `TIMEOUT` / `TERMINATED`: **Retry**.
    - Always: **Copy details**.
  - After a failure, move focus to the error panel's heading, not the Run button.

### 4. High: The stepper shows six phases but a run only reports one

- `renderer.js:7` defines six phases (`parsing, up, status, logs, stop, down`), and `renderSteps` (`renderer.js:243-269`) always draws all six.
- `main.cjs:66-68,94-106` runs one operation and reports only that phase (`starting` / `running` / `done`). `parsing` is never reported.
- After a successful `up`, the user sees one phase marked done and five marked "not started --:--:--" forever. It looks like the run stopped partway through.
- **Fix:** Model the UI on what actually runs. Show one row per operation request with status, elapsed time and result. Alternatively, have the stepper show only the phases reported for the current run. If you keep a pipeline view, mark the phases that weren't requested as "not requested" in a muted style, not as pending.

### 5. High: A successful run throws away its output

- `main.cjs:18-21,108` returns a `{ operation, ok, output, lines }` object.
- `renderer.js:146` only displays `event.result` when it is a string, so the output of a successful `status` or `logs` call is never shown. The user gets "Lifecycle finished." and nothing more.
- `logs` and `status` are only useful if their output is visible.
- **Fix:** Read `result.output` / `result.lines` and render them in a dedicated output block (monospace, scrollable, with a **Copy** button) under the operation that produced them. Keep the 600-character `cleanMessage` limit for log lines, not for this output.

### 6. High: There is no list of sandboxes or services, and no Stop or Cancel

- The app manages sandboxes that have a lifecycle (`up/status/logs/stop/down`), but the main screen shows a decorative contract card (`index.html:38-57`) and a player placeholder that nothing ever fills (`index.html:88-99`).
- There is nowhere that shows which services or sandboxes exist, which are running, or how to act on one of them.
- `main.cjs:74-91` supports aborting a run, but the UI has no Cancel control. `docs/assumptions.md:7` confirms this. A run that hangs blocks the window for 30 seconds (`main.cjs:5`).
- **Fix:** Make a project's sandbox list the main area of the screen. Show one row per service from `config.services` with these columns: name, image or target, state pill, uptime or last change, and row actions (**Start**, **Stop**, **Logs**, overflow menu with **Tear down**). Put the project-level **Up all** and **Down all** in the list header. While a request is running, replace the action button with **Cancel** and wire it to the existing `AbortController` through a new `lifecycle:cancel` IPC channel. Hide the Player panel until a launch reports a session.

### 7. Medium: Status colors contradict the text next to them

- `styles.css:105-111` makes every `.status-dot`, `.tiny-dot` and `.state-dot` green with a glow by default.
- The topbar shows a green dot next to "LOCAL SHELL" (`index.html:25`). The rail shows a green dot (`index.html:19`). The card footer shows a green dot next to "Adapter boundary ready" in the same row as "SDK CONNECTION **OFFLINE**" (`index.html:56`).
- Running and succeeded use the same green badge (`styles.css:320-321`), so a user can't tell "still running" from "done" by color.
- **Fix:** Use a single set of state colors: neutral grey for idle or disconnected, amber for in progress, green only for verified running or succeeded, and red for error. Make the dots follow real state. With no project open they should be grey. Running should get an amber or animated marker (respecting `prefers-reduced-motion`), and succeeded stays green.

### 8. Medium: At the minimum window size, the primary action is below the fold

- The minimum window is 640×560 (`main.cjs:135-136`). At ≤640px, the rail turns into a ~60px top bar (`styles.css:456-459`). It sits on top of the 64px topbar, the 28px content padding, a two-line 34px headline (`index.html:32`, `styles.css:452`), and a project card with `min-height: 260px` that stacks a `min-height: 150px` code preview below the empty state (`styles.css:207-213,448-450`).
- Adding these up from the CSS, the Run action starts well below 560px, so a first-time user at minimum size sees only marketing copy and placeholders.
- The two-column `.steps` grid at 640px (`styles.css:464`) pushes the log further down.
- **Fix:**
  - At ≤640px, hide the hero headline and intro, or reduce them to a single line, and drop the code preview.
  - Put the open/run controls first (`order: -1`), or make them sticky at the bottom of the workspace.
  - Merge the rail and the topbar into one 48px row.
  - Check by screenshotting at 640×560 that the primary button is visible without scrolling.

### 9. Medium: Screen readers get noisy and duplicated announcements

- Every `dispatch` re-renders the entire log with `replaceChildren` (`renderer.js:271-287`) inside `role="log" aria-live="polite"` (`index.html:85`). Some screen readers announce all of the replaced entries again, not just the new one.
- The same change is also announced by `#lifecycle-status` (`role="status"`, `index.html:73`) and, on error, by `role="alert"` (`index.html:75`). That's three live regions for a single event.
- `aria-label` is set on plain `div`s without a role (`index.html:24` breadcrumb, `index.html:35` version chip), and screen readers ignore it there.
- Most labels are set in 10px mono uppercase (`styles.css:134-139` and the `font-size: 10px` rules). Contrast is fine (muted on background measures 7.3:1, footer 5.3:1). The problem is size, plus 1px letter-spacing on all-caps text, which makes these labels slow to read. The code-preview line numbers measure 3.7:1.
- **Fix:**
  - Append only new log entries and remove trimmed ones, instead of replacing all children.
  - Keep a single live region for progress (`#lifecycle-status`) and drop `aria-live` from the log (`role="log"` alone is enough).
  - Use `<nav aria-label="Breadcrumb">` for the breadcrumb and plain visible text for the chip.
  - Raise label text to at least 11–12px.

### 10. Medium: There is no brand mark, and the wording is internal

- **Brand:** `index.html:15` renders the literal letters "GC" in a green square, hidden from screen readers. `main.cjs:132-144` sets no window or dock `icon`. The empty state uses a generic `✳` orbit (`index.html:46`) and the player uses a `▶` glyph. Nothing in the app is recognizable as Game Composer.
- **Wording:** "Your next world starts here." (`index.html:32`), the "CONTRACT UNVERIFIED" chip (`index.html:35`), "No contract object injected" (`index.html:49`), "Adapter boundary ready", "SDK CONNECTION OFFLINE" (`index.html:56`) and "CONTRACT SHAPE PENDING VERIFICATION" (`index.html:102`) all describe internal design states, not things the user can act on. `index.html:62` says "Running reports why the lifecycle cannot start yet", which tells users that clicking will fail.
- **Fix:**
  - Design a single SVG mark (see the references below) and use it in four places: the rail (24–28px), the app and dock icon (`BrowserWindow({ icon })` plus a packaged `.icns`/`.ico`), the empty state in place of the orbit, and the player idle state.
  - Rewrite the status copy in terms of user tasks. For example: "No project open", "Project loaded · 3 services", "Python package not found — install it to run". Delete the footer line and the unverified chip, or move them to an About or diagnostics view.

## Requested area coverage

| Area | Where it's covered | Verdict |
|---|---|---|
| Empty state | #2, #10 | It describes the system's state and offers no action. It should be "Open project" plus templates. |
| First-run flow | #1, #2, #8 | Broken. There is no open control, the run fails, and the action is below the fold at minimum size. |
| Lifecycle feedback | #4, #5, #7 | The stepper is misleading, output is discarded, and running looks the same as succeeded. There is no elapsed timer while a run is in flight (`statusText` only updates when an event arrives, `renderer.js:184-193`). |
| Sandbox list hierarchy | #6 | There is no list. Decorative panels take the space where the list should be. |
| Error recovery | #3 | The error codes are lost over IPC, and there are no recovery actions. |
| Responsive 640px | #8 | The layout reflows and doesn't overflow horizontally, but the hierarchy fails at 640×560. |
| Accessibility | #9 | The base is good (skip link, focus-visible, reduced motion, forced colors, rail roving focus). Live regions duplicate announcements, and labels are small. |
| Brand mark gap | #10 | The "GC" text tile isn't a mark, and there is no app icon. |

## What the two Dribbble references mean for this app

These are references for direction, not designs to copy. Don't reuse Docker's whale or Mesosphere's artwork, colors or layout.

1. **Docker redesign (animal plus container silhouette):** A good developer-tool mark joins a character people warm to with the shape of the thing the product manages. That gives it both personality and meaning, and it still reads at 16px. For Game Composer, the managed object is a game sandbox (a cartridge or console in a container), so the mark should be **an original creature or character shape combined with a cartridge or container outline**. For example: a cartridge outline whose label notch forms a simple creature's eyes, or a small creature riding a stacked-cartridge shape. Requirements:
   - One flat SVG with one or two colors (the existing `--green` on `--bg` is fine).
   - Recognizable as a silhouette in monochrome at 16px and 24px.
   - Used in the rail, the app and dock icon, the empty state and the player idle state (#10).
   - The illustrated empty state should use the same character, so the first-run screen feels like part of the product rather than a placeholder.
2. **Marathon / Mesosphere dashboard (a simple, capable list of sandboxes or apps):** The main screen should be **a dense, scannable list of the things you run**, with status and actions on each row. That replaces the current decorative hero and card layout. Concretely:
   - A table-like list with one row per service or sandbox: name, target or image, a state pill (idle, starting, running, stopped, error), uptime or last change, and resource or port info if the runtime reports it.
   - Row actions: Start, Stop, Logs, and an overflow menu.
   - A header with the project name and the **Up all** / **Down all** actions.
   - Selecting a row opens a right-hand detail pane (or a full-width pane at ≤640px) holding that row's step history, output and logs. This is where the existing lifecycle panel belongs.
   - The empty list is the first-run screen from #2.
   - The current design tokens stay. Hierarchy and density change, not color.

## Suggested fix order

1. #1 and #2 together, so that a user can open a project and run `up` and `status` from start to finish. Add one test that uses the real request shape.
2. #3 and #5, so that errors can be recovered from and output is visible.
3. #6 (sandbox list plus Cancel), and rework #4 into per-request rows.
4. #7, #8, #9: state colors, the 640×560 pass with screenshots, and the live-region cleanup.
5. #10: brand mark, app icon and wording, using the Docker reference above.

## Not verified

- I didn't launch the window, so there are no screenshots. Layout and fold positions come from the CSS. #8 needs a real 640×560 capture to confirm.
- I inferred the IPC error serialization in #3 from documented Electron behavior. A one-line manual check would confirm it: trigger an error and log `error.code` and `error.message` in the renderer.
- I didn't test with a screen reader, so the announcement behavior in #9 comes from the code and the ARIA rules.
