# Landing pass 3: player shots and FAQ balance

## Player captures

The two player pictures were recaptured with the current player shell
(`templates/_shared/player-shell/` after 7e50ef4, which fixed the 1.11:1 Pause pill). The old
VOID LANCER frame showed a blank lime Pause pill; the new one reads "Pause" in navy on lime.

- `player/nes-stream-a-overlay-shown.png`: sandbox `gc-p3-shot-nes`, a scratch copy of
  `templates/02-nes-local-homebrew` (streamed NES player, VOID LANCER), 768x720 window at 2x.
- `player/gb-ejs-b-overlay-hidden-running.png`: sandbox `gc-p3-shot-gb`, created through
  `sandbox.create` with `ejs-gb-gambatte`, `db-flooder` and `gb-pad` in a scratch data dir
  (EmulatorJS Game Boy player, Flooder), 800x720 window at 2x.
- Both ran `desktop/docs/screenshots/player-overlay/capture.cjs`: 7/7 checks each, records in
  `player/*-record.json`. Both sandboxes were taken down with `down` right after. The Kiri
  container count was 12 before and 12 after; `gc174-acceptance` and every other sandbox
  were not touched.
- WebP converts at 800 and 1600 wide (`cwebp -q 85`) replace the four
  `landing/assets/screenshots/player-overlay-*.webp` files; the pixel sizes are unchanged.
  New SHA-256s are in `landing/CREDITS.md`.

## FAQ

The five answers stay in two CSS columns (`column-fill: balance`). The source order is now
Docker, ROM, cost, consoles, saves, so the long consoles answer starts the right column.
Measured column bottoms: 1440 left 9104 / right 9060 (44px apart), 1024 left 8148 / right
8128 (20px apart). Before, the left column ended about 220px above the right at 1440 (pass 2 capture).
Under 1024px the FAQ is one column in that same order.

## Checks

`after/landing-{1440,1024,768,390}.jpg`, full page over HTTP: no console errors, no failed
requests, no broken images, no horizontal scroll; computed AA contrast passes at 1440 and 390.
