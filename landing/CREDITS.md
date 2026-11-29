# Screenshot credits

Every picture in `landing/assets/screenshots/` is a capture of the real Kitty app.
The WebP files are resized/cropped converts of the committed source PNGs listed below;
nothing in them is drawn, retouched or generated. The SHA-256 values are of the files
committed in this landing build.

| Landing file | Pixels | SHA-256 | Source capture |
| --- | --- | --- | --- |
| `landing/assets/screenshots/studio-home-800.webp` | 800x366 | `d8f35f256916c6cb435f352039f86d7fcb1a0bd9d9860c87ec4ad12b67d826a4` | `desktop/docs/screenshots/landing/app/light-1280/01-studio-home.png` |
| `landing/assets/screenshots/studio-home-1600.webp` | 1600x731 | `69238f303744a060452c01b3a6ac77f8b3d13477d2dab8d21cc799a7d7ce55f7` | `desktop/docs/screenshots/landing/app/light-1280/01-studio-home.png` |
| `landing/assets/screenshots/discover-800.webp` | 800x486 | `b53d0a5c3705c26b63204b68affa15129f1f106d22ce157c399df0eca979f194` | `desktop/docs/screenshots/landing/app/light-1280/03-discover.png` |
| `landing/assets/screenshots/discover-1600.webp` | 1600x971 | `b44caed80f514138e7415e39e646d9d1142c1fa0a4b5a06cf9275361003480a1` | `desktop/docs/screenshots/landing/app/light-1280/03-discover.png` |
| `landing/assets/screenshots/library-consoles-800.webp` | 800x486 | `7f0c7b51879ced3c119991955290e18e549215c118bdc9c60b8a7bb5170fa5ca` | `desktop/docs/screenshots/landing/app/light-1280/05-library-consoles.png` |
| `landing/assets/screenshots/library-consoles-1600.webp` | 1600x971 | `e96ec90557d928f42e26ff3d329bd62de66064e17890a2454c25df343ad26b76` | `desktop/docs/screenshots/landing/app/light-1280/05-library-consoles.png` |
| `landing/assets/screenshots/create-select-800.webp` | 800x486 | `e55c59f5be0c5e86302cc1acfebf9d238282d52bab26988aaba1e5c92f32855d` | `desktop/docs/screenshots/landing/app/light-1280/08-create-select.png` |
| `landing/assets/screenshots/create-select-1600.webp` | 1600x971 | `75deadfe7589c45b418decfe017a54c8a32a777b9f08cb0988e6cb4e6e3333ff` | `desktop/docs/screenshots/landing/app/light-1280/08-create-select.png` |
| `landing/assets/screenshots/create-review-800.webp` | 800x486 | `b7947fc7ef774ab048a756570005ad46d64d5aeec25a4d36354448da151ae17f` | `desktop/docs/screenshots/landing/app/light-1280/10-create-review.png` |
| `landing/assets/screenshots/create-review-1600.webp` | 1600x971 | `4a42393e6666b781e3fc01b63c491ab8a0fd18afedfd3826fc2827fbec83e7f6` | `desktop/docs/screenshots/landing/app/light-1280/10-create-review.png` |
| `landing/assets/screenshots/worlds-800.webp` | 800x486 | `31b66a0aafaf2009b9a566df77301040a3babbaaf91b9bd7e62031cd297d4402` | `desktop/docs/screenshots/landing/app/light-1280/02c-worlds-test-selected.png` |
| `landing/assets/screenshots/worlds-1600.webp` | 1600x971 | `bb094be52850bf8e3fc6bba07efa1b44f5458820ba6c810b3974c4ff10774ea1` | `desktop/docs/screenshots/landing/app/light-1280/02c-worlds-test-selected.png` |
| `landing/assets/screenshots/settings-runtime-800.webp` | 800x486 | `1ae08da0902da3cb642644fb6dc1be5564e0307adf556f5c02f99b4d67e5352c` | `desktop/docs/screenshots/landing/app/light-1280/12-settings-03-runtime.png` |
| `landing/assets/screenshots/settings-runtime-1600.webp` | 1600x971 | `cb0ffc4355335d8b60a6ec2d77fbe554c9ebb447cf638cf310940399382f9346` | `desktop/docs/screenshots/landing/app/light-1280/12-settings-03-runtime.png` |
| `landing/assets/screenshots/player-overlay-shown-800.webp` | 800x750 | `f588747d7bbb7ee6d56300886eaffb0687dd0b55d109960ca878747d153b118b` | `landing/docs/screenshots/pass3/player/nes-stream-a-overlay-shown.png` |
| `landing/assets/screenshots/player-overlay-shown-1600.webp` | 1600x1500 | `0912a2e079a1bf5b42632163415750d62dc6d6d698d824fe956750c3c9dd0636` | `landing/docs/screenshots/pass3/player/nes-stream-a-overlay-shown.png` |
| `landing/assets/screenshots/player-overlay-hidden-800.webp` | 800x720 | `2e79458a901cd9077978922b0f4f0d09c731bd4bc090e72dc70a9ff5cdc19e64` | `landing/docs/screenshots/pass3/player/gb-ejs-b-overlay-hidden-running.png` |
| `landing/assets/screenshots/player-overlay-hidden-1600.webp` | 1600x1440 | `249d0f8d6262b56999a9abd45b08eab0f368208f3cb32ab1870f1e7bb3ebff33` | `landing/docs/screenshots/pass3/player/gb-ejs-b-overlay-hidden-running.png` |

## How the app captures were made (2026-11-29)

- The seven app screens were recaptured from this worktree after items 195 (contrast fix)
  and 197 (accent picker, grouped Settings nav with subtitles), with the repo's own harness:
  `desktop/docs/screenshots/landing/capture-driver.cjs` running
  `app-capture-steps.cjs` (a copy of `opus-pages/capture-steps.cjs`) and `worlds-steps.cjs`.
  The app ran through `scripts/qa-launch.cjs`, which blocks `up`, `stop` and `down`, with a
  throwaway Electron profile (`GC_QA_USER_DATA`) and throwaway copies of the data and cache
  folders (`GAMECOMPOSER_DATA_DIR`, `GAMECOMPOSER_CACHE_DIR`). The owner's settings, running app
  and sandboxes were only read (Kiri status), never changed. `gc174-acceptance` was not touched.
- Worlds is captured with the `test` sandbox selected. `gc174-acceptance` still runs a player
  image built before item 194, so its live preview shows the old player page.
- The player pair was recaptured on 2026-11-29 with the current player shell
  (`templates/_shared/player-shell/` after the contrast fix in 7e50ef4), using
  `desktop/docs/screenshots/player-overlay/capture.cjs` on two disposable sandboxes:
  `gc-p3-shot-nes` (a copy of `templates/02-nes-local-homebrew`, streamed NES player,
  VOID LANCER, overlay showing) and `gc-p3-shot-gb` (`ejs-gb-gambatte` + `db-flooder` +
  `gb-pad`, EmulatorJS Game Boy player, Flooder, overlay hidden). Both passed 7/7 capture
  checks and were taken down afterwards; `gc174-acceptance` and every other running sandbox
  were left alone. Source PNGs and check records are in `landing/docs/screenshots/pass3/player/`.

## Games shown in the screenshots

- *VOID LANCER* v1.0.0 (player overlay capture), NES homebrew by Riyoway, MIT:
  [github.com/Riyoway/void-lancer-nes](https://github.com/Riyoway/void-lancer-nes), release v1.0.0,
  SHA-256 `5eb801aca68131a3d17fa82d8901d46f6098b878d1e00cd1c47d00c001c2405a`
  (`templates/02-nes-local-homebrew/assets/VOID-LANCER-SOURCE.md`).
- *Flooder* (Game Boy capture) is the registry entry `db-flooder`, MIT; its licence notice is in the registry repo.

## Social card

- `landing/share.jpg` (1200x630, SHA-256 `10acf945fc8a2abbbeb4c7a9ba912d6c5416bc436e26f220128923ba4064fda9`) is the Studio home WebP above,
  scaled to fit a 1200x630 canvas in the page ink colour. It is a conversion of a real capture, not a generated image.

## Notes on the crops

- `studio-home` is a top crop (2560x1169) of the 2560x1558 source, rescaled to 1600x731.
- The other app screens are scaled to 1600 wide and top-cropped to 1600x971.
- The player frames are scaled to 1600 wide with no crop (1600x1500 and 1600x1440).
- The 800w variants are half-width versions of the same captures, used by `srcset` in `index.html`.
