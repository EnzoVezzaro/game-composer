# Registry 2026.11.29.1: live check

This was a separate Kitty instance (`electron .` from this branch) with its own `--user-data-dir`, `GAMECOMPOSER_DATA_DIR` and `GAMECOMPOSER_CACHE_DIR`, reading the pinned registry `12df9d4f` (index SHA-256 `5cff9d0b…`). Date: 2026-12-05.

- `01`: Discover shows 10 templates, 21 consoles, 47 games and 21 controllers. That is the public 20 / 46 / 20 plus the built-in N64 console, game and pad. The platform filter lists Atari 5200, Atari Lynx and Mega Drive.
- `02-*`: the platform filter for `md`, `lynx` and `a5200` lists the new consoles, games and pads.
- `04`–`07`: Discover › Genesis Dungeon › Use in new sandbox. The wizard pre-selects `ejs-md-genesis` and `md-pad`, and the manifest validates. Lynx (`ejs-lynx-handy`, `lynx-pad`) and 5200 (`ejs-a5200-a5200`, `a5200-pad`) went through the same path.
- `10`, `13`, `14`: each world was started on Kiri and opened through the app's native player window. Input came from a synthetic W3C standard gamepad through the shell's gamepad poll. Each `.json` file has every frame's SHA-256 and the core's input log.

| world | window (native × scale) | core | inputs logged ok | idle static | frame changed after input |
|---|---|---|---|---|---|
| Mega Drive · Genesis Dungeon | 960×672 (320×224 ×3) | genesis_plus_gx | 16 | no (animated) | yes: title → dungeon, 9 distinct frames |
| Lynx · Tree Jumper | 1120×714 (160×102 ×7) | handy | 16 | no (runner) | yes: Start paused the game, then the frame stayed fixed |
| Atari 5200 · Curse of the Lost Miner | 1280×768 (320×192 ×4) | a5200 | 16 | yes | yes: the joystick moved it from the menu to the instructions |

Afterwards, all three worlds were taken down through the app (`down`), their images were removed, and the throwaway folders were deleted. The owner's sandboxes, including gc174-acceptance, were left alone.
