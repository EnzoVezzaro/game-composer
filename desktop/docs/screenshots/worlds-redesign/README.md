# Worlds redesign — real-app captures

Captured from the real app (real preload, IPC, Python bridge and Kiri) in a separate Electron
process with a throwaway `userData` folder:

```sh
GAMECOMPOSER_PYTHON=<repo .venv python> npx electron scripts/evidence-worlds/capture.cjs \
  docs/screenshots/worlds-redesign <scratch userData dir>
```

The script opens one **disposable** sandbox (template `02-nes-local-homebrew` from this
worktree), runs it through Start → Logs → Stop (Cancel first, then confirm) → Start → Remove
containers (confirmed), then closes that project in the app only. Every other project Kiri
reports was left alone: `gc174-acceptance` (`gc-7c345389a908-nes`) was still `Up` after each run,
and the owner's app process was never touched. Each status, port and URL on screen is real
Kiri output.

| File | What it shows |
| --- | --- |
| `01-light-1280-before-start.png` | Before any action: the disposable sandbox is stopped and `Start` is its primary action |
| `02-light-1280-busy-starting.png` | Busy state while `up` runs: Cancel only, `Starting…` label |
| `03-light-1280-running.png` / `04-light-1024-running.png` | Running: `Open player` primary, address + copy, health, detail panel |
| `05-dark-1280-running.png` / `06-dark-1024-running.png` | Same, dark |
| `07-light-1280-row-menu.png` | Overflow menu: Restart, Copy address, then the danger items Stop… / Remove containers… |
| `08-light-1280-confirm-stop.png` | Confirmation naming the exact target and what happens |
| `09-light-1280-stopped.png` | After a confirmed Stop: `Start` primary, last action with relative time |
| `10-light-1280-filter-stopped.png` | The `Stopped` count chip used as a filter |
| `11-dark-1024-stopped.png` | Stopped, dark, 1024 (list full width, detail below) |
| `12-dark-1280-confirm-down.png` | Remove containers confirmation, dark |
| `13-light-1280-removed.png` | After `down`: containers removed |
| `14-light-860-compact.png` | Compact layout below 1024 |
