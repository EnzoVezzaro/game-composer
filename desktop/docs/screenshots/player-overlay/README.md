# Kitty player shell — real-session evidence

Generated: 2026-11-29. All captures came from **disposable** Kiri sandboxes
created from this worktree and were removed afterwards. `gc174-acceptance` and
every other pre-existing sandbox were never stopped, rebuilt or recreated.

## What is proved

One generated player shell (`templates/_shared/player-shell/`) is now embedded
byte-for-byte in every player page, including jsnes templates, EmulatorJS
templates, the console duo, `examples/*`, `tests/cli` and all 13 registry-staging
EJS consoles. The native window takes the console platform from the manifest
row through `sandbox:openUrl` and sizes its content to an integer multiple of
the native picture that fits the display work area (`setAspectRatio`, resizable,
fullscreenable, no page chrome). The overlay toggles with H/F1 or the always
visible button, auto-hides after inactivity and exposes Play/Pause, Reset,
Save/Load slots, mute/volume, fullscreen, screenshot, speed, keymap help, a
mouse/touch D-pad + A/B/X/Y pad, gamepad status and the phone QR invite where
supported.

## Sessions

Each session ran in a real Electron window using the shipped
`desktop/src/player-window.cjs` policy, against a live loopback player and the
pinned game/core. `capture.cjs` asserts seven checks per session and writes four
frames: overlay shown, overlay hidden while the game runs, overlay actions, and
after virtual-pad input.

| Session | Sandbox source | Native content | Checks | Frames |
| --- | --- | --- | --- | --- |
| `nes-jsnes` | `examples/nes/gamecomposer.yml` (jsnes, 8-Bit Table Tennis) | 768×720 = 3×256×240 | 7/7 | `nes-jsnes-a-overlay-shown.png`, `-b-overlay-hidden-running.png`, `-c-overlay-actions.png`, `-d-virtual-pad-input.png` |
| `nes-stream` | `templates/02-nes-local-homebrew/gamecomposer.yml` (headless jsnes WebSocket, VOID LANCER) | 768×720 = 3×256×240 | 7/7 | `nes-stream-*.png` (shows the Phone controller invite and 3 save slots) |
| `snes-ejs` | `templates/06-snes-url-homebrew/gamecomposer.yml` (EmulatorJS snes9x) | 768×672 = 3×256×224 | 7/7 | `snes-ejs-*.png` |
| `gb-ejs` | `registry-staging/consoles/ejs-gb-gambatte/image` + pinned Flooder ROM (EmulatorJS gambatte) | 800×720 = 5×160×144 | 7/7 | `gb-ejs-*.png` |
| `duo-nes` | `templates/10-console-duo/gamecomposer.yml`, `nes` service | 768×720 = 3×256×240 | 7/7 | `duo-nes-*.png` |
| `duo-snes` | `templates/10-console-duo/gamecomposer.yml`, `snes` service | 768×672 = 3×256×224 | 7/7 | `duo-snes-*.png` |

All 42 checks passed (6 sessions × 7 checks). In every session the canvas's CSS box filled the native
window, hiding the overlay did not unmount the canvas or stop the emulator,
save and load reported results, and pressing the on-screen START button changed
the canvas image hash (recorded in each `*-record.json` as before/after SHA-256).
The `b-` frames show the game with only the small restore button and hint left
on screen; the `c-` frames show the restored overlay after save/load/pause.

Screenshots are 2× device-scale PNGs. Per-frame SHA-256s, URLs, window sizes,
status strings and all check results are in `*-record.json`.

## How existing sandboxes get the new page

A running container keeps the player page that was baked into its image. To get
this shell:

1. Rebuild/recreate the sandbox from the updated worktree config, e.g.
   `gamecomposer.cli --file <manifest> down <service>` followed by
   `gamecomposer.cli --file <manifest> up <service>`. The runtime hashes the
   whole build context (including `player.html`), so any rebuilt image picks up
   the change automatically; images from the old context are not reused.
2. For an existing instance you must keep running, stop/down and up again after
   the image is rebuilt. There is no live file injection into a running Kiri
   container, so a running old image cannot be patched in place.

`gc174-acceptance` was deliberately left as-is; if the owner wants it on the new
shell it must be rebuilt/recreated using step 1.

## Reproducing

```sh
node templates/_shared/player-shell/build.cjs            # regenerate all pages
.venv/bin/python -m gamecomposer.cli --file <manifest> up --new --no-open --json <service>
node desktop/docs/screenshots/player-overlay/capture.cjs --url <loopback-url> --platform <nes|snes|gb|gba> --prefix <name>
.venv/bin/python -m gamecomposer.cli --file <manifest> down <service>
```

`capture.cjs` needs `PLAYWRIGHT_CORE` and `GAMECOMPOSER_ELECTRON` (or the
documented defaults). It only accepts loopback URLs.

## Not covered here

- The N64 `frame` engine is wired to the shared shell but no N64 sandbox was
  started in this run (its gopher64 image is large and the task's required
  platforms were NES/SNES/GB/console duo).
- The phone QR invite button is now visible in the `nes-stream` overlay (the
  strict CSP was corrected to allow the same-origin hook), but the QR was not
  re-scanned here; item 187's separate LAN evidence still covers the bridge.
- Screenshot/fullscreen/speed/mute are implemented and source-tested, but the
  live captures only assert save, load, pause and virtual-pad frame change.
