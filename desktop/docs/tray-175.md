# Menu bar item (item 175)

A macOS menu bar item (Electron `Tray`) that shows what Kiri is running for Game Composer.

| File | Role |
|---|---|
| `src/insight.cjs` | Read-only Kiri collector: `kiri version`, `info`, `ps -a --filter label=gamecomposer.managed=true`, `container inspect`, `stats --no-stream`. Missing values are `null`, shown as "n/a". |
| `src/tray-menu.cjs` | Pure presentation: badge, tooltip, warning state and the Electron menu template. |
| `src/tray.cjs` | Tray controller: template icon, refresh loop (5 s idle, 2 s while the menu is open), refresh before the menu pops up, action error reporting, cleanup. |
| `src/settings.cjs` | `userData/settings.json` with `showInMenuBar` (default `true`). |
| `scripts/tray-preview.cjs` | Standalone Electron entry showing only the tray with real Kiri data: `npx electron scripts/tray-preview.cjs`. |
| `assets/brand/tray/` | Template icons, 16/32 px, normal and warning. |

Status rules: `running` only when Kiri says the container is running. An exit after `kiri stop` (code 0, 137, 143) is `stopped`; any other exit, OOM kill, dead state or Kiri error is `error`. The icon switches to the warning variant when Kiri is unreachable or any sandbox is in error; the title next to it is the running count.

Set `GAMECOMPOSER_KIRI` to choose the Kiri binary. Pointing it at a missing path is how the "Kiri unreachable" screenshot was simulated.

Known limit: macOS does not re-render a native menu while it is open. The data refreshes right before the menu opens and on every poll, so the next open (and the badge) is current; the menu shows "Updated HH:MM:SS".

The tray is wired into the desktop app. Stop, Down, and Logs use the SDK lifecycle for the exact manifest, instance, and service; before acting, the main process refreshes `gamecompose ls` and checks that exact identity is still listed. The UI navigation bridge carries only the manifest, instance, service, and destination kind.

Screenshots in `docs/screenshots/175/` come from the preview entry against the real Kiri on the dev machine; files marked `SIMULATED` used `GAMECOMPOSER_KIRI=/nonexistent/kiri`.

## Wired-app verification (this branch)

Captured in the real app (not the preview entry):

- `verified-light-menu-two-instances.png` — two sandboxes of `01-nes-url-homebrew` (`#1`, `#2`) running with real uptime, CPU and memory.
- `verified-stop-only-one.png` — after Stop on `#2` in the menu: `#2` moved to "Other sandboxes" (`Exited (143)` in `kiri ps`) while `#1` kept running.
- `verified-dark-menu.png` — same menu with the system appearance in dark mode; light mode was restored afterwards.
- `SIMULATED-kiri-unreachable-wired-app.png` — app launched with `GAMECOMPOSER_KIRI=/nonexistent/kiri`; the warning state is simulated, never a real Kiri outage.

The "Show in Menu Bar" checkbox wrote `userData/settings.json` (`showInMenuBar: false/true`); restarting with `false` showed no status item, and restarting after re-enabling showed it again. Tray "Show in app" and "Logs" were clicked and reached the renderer (Sandboxes view and logs panel). **Native-menu observation:** the Orca computer build used here reports `supports.surfaces.menubar = false` and `supports.surfaces.menus = false`, so it cannot see the macOS status item or its popup menu. The verified captures above are real integrated-app menus observed and clicked through the macOS System Events accessibility tree (`menu bar item 1 of menu bar 2` for the Electron pid), with the menu window (layer 101, same pid) located via `CGWindowListCopyWindowInfo` and captured with `screencapture -x -o -l <window id>`; the app window itself was inspected with `orca computer`. This is a real observation of the native menu, not a phase-one preview, but it is not an `orca computer` observation. Closing the main window could not be exercised because that Electron window was on another Space and AX refused the close action; the tray did keep working with no visible window.

## UI/UX references considered

Owner references: `ui-ux-pro-max-skill`, `3D-Experiences`, `threejs-skills`, `ui-skills threejs`, <https://motion.dev/>. The first four are not installed in this workspace, and Motion.dev is a React/JS/Vue animation library (layout, gesture, scroll, spring and Three.js animation). None was applied: item 175's surface is a native macOS `NSStatusItem` and native `NSMenu`, where motion, gestures, layout transitions and 3D are owned and animated by AppKit. Adding a web animation library or Three.js would not change that menu and would break the native feel the owner asked to preserve. The applicable principle taken from these references is "motion only where it serves a real interaction": here the real interaction is live insight, so the tray uses a template image tinted by macOS, a monospaced-digit running-count badge, a 5 s/2 s refresh cadence and a "Updated HH:MM:SS" marker instead of custom animation. No dependency or animated UI was added for the references.
