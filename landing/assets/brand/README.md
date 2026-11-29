# Kitty brand assets (landing copy)

The only logo is `kitty_logo.png`: the owner's tuxedo pixel cat with lime headphones on a
console, with the KITTY / THE GAME COMPOSER wordmark. Every file here is a byte-identical
copy of a file in `desktop/assets/brand/`, which cuts them from that logo with
`node scripts/build-brand-assets.cjs` and `python3 scripts/build-app-icon.py`.
Nothing here is redrawn. The older orange cat-and-crate SVGs were removed from the
landing; do not bring them back.

| File | Source | Use on the landing |
|---|---|---|
| `kitty_logo.png` | `desktop/assets/brand/kitty_logo.png` | Footer brand mark |
| `logo/kitty-head.png` | `desktop/assets/brand/logo/kitty-head.png` | Header mark next to the Kitty wordmark |
| `png/icon-16.png`, `png/icon-32.png` | `desktop/assets/brand/png/` | Favicon |
| `png/icon-256.png` | `desktop/assets/brand/png/` | Apple touch icon |

To refresh after the desktop set changes, copy the same files again from
`desktop/assets/brand/` and check them with `cmp`.
