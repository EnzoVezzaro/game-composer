# Player-shell overlay contrast (v0.2.0 pre-release)

The overlay in `templates/_shared/player-shell/shell.css` was measured in
real Chromium (Electron) with
`npx electron scripts/contrast-audit/player-shell.cjs <out.json> <shotDir>`
(run from `desktop/`). The script loads the generated player
(`templates/02-nes-local-homebrew/image/player.html`), paints a game frame
behind the overlay in four colours (dark `#000`, bright `#fff`, grey `#808080`,
lime `#c7f144`), and forces 12 controls into six states: normal, hover,
focus-visible, active, pressed (`aria-pressed` / `data-pressed`) and disabled.

Thresholds: text 4.5:1, control boundary 3:1, focus ring 3:1, and no opacity
fade.

| | Measurements | Failing | normal | hover | focus | active | pressed | disabled |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| before | 288 | 152 | 44 | 8 | 44 | 8 | 4 | 44 |
| after | 288 | **0** | 0 | 0 | 0 | 0 | 0 | 0 |

After the fix, the lowest values were: text 6.53:1, boundary 5.96:1, focus ring 14.14:1.

Root causes:
- **Pause lime on lime (1.11:1).** `#start` (1,0,0) lost to
  `#controls button:hover:not(:disabled)` (1,2,1), so hover and active
  painted lime text on the lime fill. The rules are now `#controls #start…`
  and keep ink on lime in every state.
- **Button boundaries were 2.29:1.** The border `#4b5361` sat on
  `#282d37` and a translucent panel. It is now `--line #8a93a3` (5.96:1 on the panel).
- **Translucent surfaces.** The panel gradient faded to `transparent`, and the
  toggle and hint used `…dd` alpha, so contrast depended on the game frame.
  Every surface is now opaque, and the toggle and hint carry a dark 2px halo
  so they stay visible over bright or lime frames.
- **Disabled controls used `opacity:.45`** (and the select used the browser's
  default 0.7). They are now full opacity with muted text and a dashed border.

`before/` and `after/` hold one PNG per frame (Pause hovered, Mute pressed,
Save disabled, Reset and the toggle focused) and the full per-state
`report.json`. The regression test is `desktop/test/player-shell-contrast.test.cjs`.

## Real player session (`session/`)

On 2026-11-29 a disposable sandbox was created with `sandbox.createFromUrls`,
using the new N64 example (gopher64 v1.2.4 and Tortimer, MIT). It ran in Kiri and
the published player was opened in Chromium:
- `n64-tortimer-overlay.png`: Tortimer's menu rendered by real gopher64 with
  the overlay shown.
- `n64-tortimer-pause-hover.png`: Pause hovered, `rgb(31,36,48)` on
  `rgb(185,230,55)` (10.67:1). The old CSS gave 1.11:1 here.
- `n64-tortimer-focus.png`: keyboard focus ring.
- `session.json`: `/status` showed `frames` 594 → 599 with `error: null`.

The sandbox container and its image were removed afterwards
(`n64: removed`, `kiri rmi`).
