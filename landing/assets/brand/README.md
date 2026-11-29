# Kitty brand assets (landing copy)

The only logo is `kitty_logo.png`: the owner's tuxedo pixel cat with lime headphones on a
console, with the KITTY / THE GAME COMPOSER wordmark. `desktop/scripts/build-brand-assets.cjs`
cuts every crop from it (`node desktop/scripts/build-brand-assets.cjs`, needs ImageMagick).
Nothing here is redrawn. The older orange cat-and-crate SVGs were removed; do not bring them back.

| File | Source | Use on the landing |
|---|---|---|
| `kitty_logo.png` | `desktop/assets/brand/kitty_logo.png` (byte copy) | Source copy, not placed on the page |
| `logo/kitty-face.png` | `desktop/assets/brand/logo/kitty-face.png` (byte copy) | Header badge, cat head |
| `logo/kitty-wordmark.png` | `desktop/assets/brand/logo/kitty-wordmark.png` (byte copy) | Header badge, KITTY lettering |
| `logo/kitty-lockup-alpha.webp` | `desktop/assets/brand/logo/kitty-lockup-alpha.png`, `cwebp -q 90 -alpha_q 100` | Hero stage and footer |
| `png/icon-16.png`, `png/icon-32.png` | `desktop/assets/brand/png/` | Favicon |
| `png/icon-256.png` | `desktop/assets/brand/png/` | Apple touch icon |

The face, wordmark and lockup cut-outs only work on dark grounds: the flood fill that removes
the logo's tile also clears the plate behind the cream KITTY letters.

To refresh, rerun the build script, copy the PNGs again and check them with `cmp`, and rebuild
the webp with the cwebp command above.
