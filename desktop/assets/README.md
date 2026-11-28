# Desktop brand assets

## `game-composer-logo.svg`

The Game Composer logo: a sitting fox whose back is built from stacked container blocks (3, 2, 1), with an orange geometric head and tail on a green rounded tile, next to the "Game Composer" wordmark.

It is original artwork drawn for this project: no traced, copied or trademarked marks. The stacked-block body is a nod to the general container-animal style, using a fox rather than any existing mascot.

### Views

The file holds two SVG views, so one source covers both uses:

| Reference | Shows | Use for |
| --- | --- | --- |
| `game-composer-logo.svg` or `#lockup` | Tile and wordmark (530 × 140) | Headers, about screens, docs |
| `game-composer-logo.svg#mark` | Tile only (square) | The 34 px rail brand slot, small icons |

The tile's corner radius (35 of 120) matches the rail's `.brand-mark` (10 of 34), so the mark sits exactly on that slot's green background.

### Palette

| Role | Hex |
| --- | --- |
| Tile, "Composer" | `#b0f078` (`--green`) |
| Fox head and tail, underline | `#f5a85d` (`--orange`) |
| Blocks, eyes, nose | `#14200f` |
| Muzzle, tail tip | `#f6efe2` |
| "Game" | `#ecf0e9` (`--text`) |

The wordmark is light text, made for the dark UI (`#101411`). On a light background, use `#mark` alone.

### Rules

- SVG only; no raster copies in the repo. Export PNGs at build time if a platform needs them.
- No external references (fonts, images, scripts). The wordmark uses the Arial/Helvetica system stack.
- Keep `<title>` and `<desc>`; `desktop/test/logo.test.cjs` checks them.
