# Settings fix: real-app screenshots

Captured 2026-11-28 from the real Electron app on this worktree's branch
(`EnzoVezzaro/gc-settings-fix`), macOS arm64, Kiri 0.2.2, Python 3.12.9 from the
worktree `.venv`. To reproduce:

    npx electron scripts/capture.cjs docs/screenshots/settings-fix docs/screenshots/settings-fix/capture-settings-steps.cjs

How they were taken:

- `scripts/qa-launch.cjs` guards the app: `up`, `stop` and `down` are refused,
  so no container was started, stopped or removed. Read-only `config`/`status`
  and the Kiri listing are real.
- The app ran against a **throwaway userData folder** (deleted afterwards), so
  the owner's `settings.json` and running app were not touched. Theme was
  switched with a real save into that folder, so Appearance shows `Your setting`
  on the theme.
- A frame is only written once detection finished (section `aria-busy="false"`,
  no `Detecting…` tags) and the matching section is current.
- The project crumb shows `gc174-acceptance` because the app reopens projects
  that own sandboxes in the Kiri listing (manifest read only). The sandbox
  itself was not changed.

| File | What it shows |
| --- | --- |
| `settings-{light,dark}-appearance.png` | Theme (your setting), accent, density, reduced motion switch (defaults tagged) |
| `settings-{light,dark}-language.png` | Language with its default tag |
| `settings-{light,dark}-runtime.png` + `-lower` | Kiri path, version 0.2.2, socket; Python path and 3.12.9, all `Auto-detected · <where>`; Re-detect buttons beside their fields; sandbox defaults |
| `settings-{light,dark}-registry.png` + `-lower` | Registry status (Online · 17 entries) with Refresh, effective index URL, pinned commit, cache size, cache folder, Clear cache disabled with the reason, offline switch |
| `settings-{light,dark}-library.png` | Detected data folder with a working Open in Finder |
| `settings-{light,dark}-sandboxes.png` | Restart policy and two switches, all `Default` |
| `settings-{light,dark}-controllers.png` | One row per registry console with its effective default controller |
| `settings-{light,dark}-menuBar.png` | Show in menu bar: on, `Default` (same default as the tray) |
| `settings-{light,dark}-about.png` + `-lower` | Update channel (repository checkout), app 0.1.0, build, Electron, Chromium, Node, Python, Kiri, platform, licenses |
| `settings-light-runtime-after-redetect.png` | Runtime after clicking Re-detect Kiri, then Re-detect Python |
| `topbar-{light,dark}.png` | Top bar without the cat mark (owner request): `Kitty / Settings`, project crumb, chips |
| `capture-report.json` | Text of every row per section/theme, plus the Re-detect record: accessible label, duration, top-bar chip text before/after, status, focus |

From `capture-report.json` (Re-detect, real clicks): `Re-detect Kiri` took about
0.5 s and re-listed Kiri (the chip went 12 → 13 in listing as live sandboxes
changed); `Re-detect Python` took about 0.3 s and re-ran the Python check. Both
ended with `Detection finished.` and focus back on the button that was pressed.
