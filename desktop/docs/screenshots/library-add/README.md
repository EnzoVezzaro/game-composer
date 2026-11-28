# Library: Add console / game / controller → build a world

Captured 2026-11-28 on macOS (dev host) from the real Electron app, using the guarded QA launcher
(`scripts/qa-launch.cjs` blocks up/stop/down) and `capture-steps.cjs` in this folder. The library
lived in an empty, throwaway `GAMECOMPOSER_DATA_DIR`, so the user's real library and every existing
sandbox (including `gc174-acceptance`) were never touched. **Create was never pressed.**

The game is `examples/nes/green.nes`, an original ROM built by `examples/nes/make_rom.py` in this repo.

## Run 1: add items (first app process)

| File | Shows |
| --- | --- |
| `01-controllers-empty-with-add.png` | The tab from the owner's screenshot: lime **Add controller** in the header and in the empty state |
| `02-consoles-empty-with-add.png` | Consoles tab, empty, with **Add console** |
| `03-add-console-form.png` | Console core from the registry list; CPUs, memory and port start from that console's manifest |
| `04-add-console-validation.png` | Bad memory value caught before anything is saved |
| `05-consoles-saved.png` | Saved console config: `nes · jsnes-nes · 2 CPU · 384MiB · port 9191 · network bridge` |
| `06-add-game-form-detected.png` | Path to the ROM entered; Python detected NES and preselected the saved console |
| `07-games-saved.png` | Game hashed and stored locally (SHA-256 `ee1977…4b33`) |
| `08-add-controller-form.png` | NES pad with button A remapped to `west` |
| `09-controller-remove-confirm.png` | A spare controller: Remove asks once more before removing |
| `10-controllers-saved.png` | Spare removed; the remapped pad remains |

## Run 2: restart (new app process on the same data folder)

| File | Shows |
| --- | --- |
| `11-after-restart-consoles.png`, `12-…games.png`, `13-…controllers.png` | All three items are still there after the restart |
| `14-edit-console-form.png` | Edit form for the saved console (opened only, not saved) |
| `15-create-library-set-preview.png` | Create → **Library set**: pick the game; the saved console and controller are picked by default |
| `16-create-configure-validated.png` | Continue: Python checked the name and validated the manifest. Stage 2 of 3; nothing created |
| `create-selection.json` | Ids picked in Create (game, console config, controller config) |
| `create-manifest-preview.yml` | The manifest from the Configure editor: `cpus: 2`, `memory: 384MiB`, `port: 9191`, `a: west`, `./assets/green.nes` |

## Reproduce

```sh
D=$(mktemp -d)
GAMECOMPOSER_DATA_DIR=$D GC_CAPTURE_RUN=1 npx electron scripts/capture.cjs docs/screenshots/library-add docs/screenshots/library-add/capture-steps.cjs
GAMECOMPOSER_DATA_DIR=$D GC_CAPTURE_RUN=2 npx electron scripts/capture.cjs docs/screenshots/library-add docs/screenshots/library-add/capture-steps.cjs
```

Not captured: the native "Choose file…" dialog. The script types the path into the same field, which
runs the same detection and save. Not checked on a Linux host.
