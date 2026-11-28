# Kitty showcase templates

Ten complete, runnable `gamecomposer.yml` templates. A single manifest is the whole template: Kitty reads it, downloads and SHA-256 verifies pinned assets, builds the local Kiri sandbox image, provisions resources/controls/network/outputs, and runs the game in an isolated container.

Run any one with:

```sh
gamecompose --file templates/<template>/gamecomposer.yml up
```

| # | Template | Showcases |
|---|---|---|
| 01 | `01-nes-url-homebrew` | NES 8-Bit Table Tennis from pinned URL (default out-of-box) |
| 02 | `02-nes-local-homebrew` | Same real game from local asset (offline config B) |
| 03 | `03-nes-keyboard-first` | Zero gamepads, minimal controls, small footprint |
| 04 | `04-nes-resource-boost` | Boosted cpus/memory, restart-on-failure, longer grace |
| 05 | `05-nes-no-network` | Local ROM/player; Kiri bridge network required for the browser port (outbound isolation is not guaranteed) |
| 06 | `06-snes-url-homebrew` | SNES Pocket Bugs via EmulatorJS 4.2.3, pinned URL |
| 07 | `07-snes-local-homebrew` | Same SNES game from local asset, digest verified |
| 08 | `08-snes-six-button` | Two gamepads and full six-button SNES mapping |
| 09 | `09-snes-audio-off` | Browser video with audio disabled |
| 10 | `10-console-duo` | Two sandboxes in one manifest (NES + SNES, dependency ordered) |

Games are real homebrew titles with pinned provenance: 8-Bit Table Tennis (mike42, SHA `05122457672f95...`) and Pocket Bugs (eoinjordan/snes-studio, SHA `f1e3c67382b2de...`). No commercial ROMs, BIOS, firmware or credentials are included. PS3 and non-Linux guest targets are out of scope (schema preflight blocks them). Each template passed the authoritative v0.2 schema and local asset checks; no playability PASS is asserted without a real Kiri create/start plus input-correlated frames.
