# Item 191 — Opus 5.5 full-page product review

Branch `ceo/opus-pages`, based on pushed `main` `1c14f9f`. Local commits only: no push, PR, merge or deploy.

The three kitti_screen references were used as **inspiration**: cream ground, white rounded cards, lime primary actions, navy ink, pixel display type, voxel art, the mascot, the STUDIO / FIND / SETTINGS rail and friendly empty states. The product keeps its own identity (the pixel faces, the transparent full-Kitty rail logo and the app icon set) and **every feature and control**.

The changes are:

- **Styles:** a new stylesheet, `desktop/src/styles/opus-pages.css`, loaded last.
- **Markup:**
  - a `data-source` tag on each Create source button;
  - the two rail sponsor anchors;
  - removal of the Settings decoration, at the owner's request.
- **Main process:** one addition, an exact-URL allowlist for the sponsor links (`desktop/src/sponsor-links.cjs`).
- **Library covers (owner request):**
  - Games show their own uploaded cover. A new read-only Python op, `library.cover`, returns it as a data URI and only reads files the library itself stored and hash-checked.
  - Consoles and controllers use a built-in hardware art catalog (`desktop/src/hardware-art.js`).

## Per-page before → after

The before frames (`before/light-1280`, `before/dark-1280`) were captured from `1c14f9f` with the same harness. The after frames are in `after/*`.

| Page | Before (divergence from references) | After |
| --- | --- | --- |
| Rail (every page) | About 90px of empty space sat between the logo and STUDIO. The transparent logo file has 21% empty canvas above the art and 25% below it | Negative margins pull the group labels up under the mark. The logo file, its 184×184 size and its `alt` are unchanged. A new **SUPPORT** group with Ko-fi and GitHub Sponsors sits directly above SETTINGS |
| Studio home | Already close to the reference | Only the rail changed. The hero, chips, quick start, recent projects and templates are all intact |
| Worlds | The live voxel stage rendered as a muddy olive slab (Lambert shading on the `--lime-soft` ground) | In light themes the stage canvas gets a brightness lift, so it reads as the reference's bright lime. Dark is unchanged. Up all, Stop all, Down all, New instance, Open player, Logs, the Phone controller menu item and Edit manifest are all intact |
| Discover grid / detail / filters | Close to the reference | The detail card gets the standard card shadow. Frame `15b` shows the Consoles kind filter working |
| Discover empty | A small dashed line in the mono font | A centred white card with the kitty mascot, a lime dashed border and the same text |
| Library (consoles / games / controllers) | **Bug:** the global Worlds `.card-actions { grid-column: 2 }` rule leaked into Library cards. Each card split into a tiny thumbnail column next to stacked Edit/Remove buttons, and titles wrapped badly | Cards stack like the reference: full-width cover, title, meta, then an Edit / Remove row pinned to the bottom, with a hover lift. The favourite heart stays on the cover. **Covers:** each game shows its own uploaded cover, and falls back to the pixel scene when it has none. Consoles show a drawing of their platform (NES, SNES, N64, or a generic box) and controllers show their pad type (NES pad, SNES pad, N64 pad, keyboard) |
| Create wizard – Select | Text-only source tiles in 3 columns left the URL sources tile alone on its own row | A 2×2 picker. Each source has a voxel glyph (grass block, bookshelf, gamepad, crate) and the selected source shows a green check, like the reference template picker. The URL/N64 fields (`08b`) and the library source (`08c`) are intact |
| Create – Configure / Review | Matches the reference stepper | Unchanged. Cancel, Back, Continue and Create are all present |
| Manifest editor | The aside scrolled away from the editor | The aside stays sticky beside the editor. Validate and Save are intact |
| Settings (all nine sections) | The decoration cramped the control column, so detected paths were cut off. The decoration was also a hard-edged cat crop pasted over a grass block | The control column is wider. After two rounds of owner feedback ("only use the kitty", then "let's just remove this"), the decoration is **removed** entirely, markup and CSS |
| Onboarding tour | Matches the reference welcome card | Unchanged (`16a` step 1, `16-tour-step-3`) |
| Native player overlay | Already lime and rounded since item 188 | Unchanged. Re-captured visible and hidden via the toggle (`after/player`) |
| Dark theme, 1024 compact, reduced motion, Spanish | — | All re-captured. At 1024×720 the rail, including the SUPPORT group, fits without scrolling |

## No feature removed: checklist (verified in the running Electron app)

The capture harness (`capture-steps.cjs`) refuses to write a frame unless the expected heading, the active rail item and the key phrases are present.

| Feature | How it was verified |
| --- | --- |
| Rail destinations | Live DOM shows Studio, Worlds (count 2), Discover, Library and Settings, with all original ids |
| Studio controls | Live DOM checklist: `open-file`, `quick-create`, `quick-discover`, `quick-worlds`, `studio-readiness`, `template-list`, `tour`, `tour-skip`, `tour-next`, `runtime-chip` |
| Worlds actions (item 187) | A live text audit requires Up all, Stop all, Down all, New instance, Open player, Logs, Phone controller and Edit manifest. The row kebab menu was opened with **Phone controller** visible (`02b-worlds-phone-menu.png`) |
| Phone controller QR (item 186) | The menu item is reachable as above. The `virtual-controller` tests pass |
| Create → visible (item 185) | Select → Configure → Review walked in the app (frames 08, 09 and 10). `create-visible.test.cjs` passes |
| SQLite catalog + URL/N64 wizard (item 189) | The URL source opens the N64 preset fields (`08b-create-url-n64.png`). The catalog tests pass |
| Native player + hideable overlay (item 186) | Captured with `capture-player-overlay.cjs` under the real `player-window.cjs` policy. Clicking `#toggle-controls` changed `aria-expanded` from true to false, hid `#controls`, set `body[data-controls=hidden]` and showed the hint. Start, Save and Load are present |
| Settings: nine groups | appearance, language, runtime, registry, library, sandboxes, controllers, menuBar and about. Each group was navigated to and captured (`12-settings-01…09`) |
| Discover search / filters / detail | Empty search (`15`), the Consoles kind filter (`15b`), and the read-only detail with Add to library and Use in new sandbox (`04`) |
| Library tabs / Add / Edit / Remove / favourite | Rendered on every card (frames 05, 06 and 07). The library tests pass |
| Tour Next / Skip | Steps 1 and 3 captured |
| Transparent full-Kitty logo + app icon set | The `rail-mark` markup is unchanged (same file, 184×184). The icon files are untouched |

## Settings round trip (owner request: change, save, retest)

Script: `settings-roundtrip.cjs`. It runs in the real app against an **isolated profile** (`GC_QA_USER_DATA`), so the owner's real settings were never touched. There are three launches:

1. **change:** every safe control in all nine groups is changed through the UI, and each change must be saved before the next one starts. **19 changes** were made, across theme, accent, density, reduced motion, language, the Python override, CPUs, memory, the port range, the pinned registry version, cache size, offline, restart policy, confirm before removing, keep data, two controller defaults and the menu bar. The theme, reduced motion, density and Spanish were all applied live.
2. **verify:** after a fresh launch, **19 of 19 persisted**. Each form shows the saved value with the "Tu ajuste" tag, the app came back in Spanish, and the Python chip reads "Settings override". Then "Reset this section" was pressed in each group.
3. **reset:** after a fresh launch, defaults are back (theme `system`, English, comfortable density, no reduced motion).

Deliberately left alone: `library.dataFolder`, `registry.url`, `runtime.kiriPath` and `runtime.socket`, because changing them would repoint real data or the Kiri daemon.

**Finding (reported, not changed):** the Controllers section has no "Reset this section" button; existing code hides it on purpose for `controllers` and `about`. Controller defaults therefore stay as set until the user picks again. This is existing behaviour, so it was not changed here.

Frames: `after/settings-roundtrip/change-*.png`, `relaunch-*.png` and `after-reset-appearance.png`.

## Library covers (owner request)

- **Games:** a game's own cover comes first. `library.cover` (Python, read-only) returns a data URI only if the file sits under the library store, keeps an allowed image suffix and size, and still matches the SHA-256 recorded when it was added. A moved or tampered file yields no image. Five new pytest cases cover these rules (`tests/registry/test_library_cover.py`; the registry suite is 67/67 pass).
- **Real-app check:** an isolated profile's library folder pointed into scratch. A local game was added there with a PNG cover, and the Games card showed `data:image/png;base64,…`, which is the uploaded cover. The real library was not touched.
- **Consoles and controllers:** `hardware-art.js` is a catalog of original pixel drawings, chosen by platform and pad type. Discover's console and controller entries use the same art. Five new unit tests cover it.
- **Not done yet, waiting on an owner decision:** for games with **no** cover, an image from the web or a frame from the game. Both are listed under "Open decisions" below.

## Rail logo tagline (owner request)

The tagline "THE GAME COMPOSER" is drawn near-white in the transparent logo, so it was almost unreadable on the cream rail. Light themes (including System when the OS is light) now show `assets/brand/kitty-logo-light.png`, a copy of the logo where only the tagline rows are recoloured: the letters are navy ink and "GAME" and the rules are a deeper green. Dark themes keep the original file unchanged. Real-app check: the visible image is `kitty-logo-light.png` in light and system, and `kitty-logo-transparent.png` in dark. Frames: `after/logo/rail-light.png` and `after/logo/rail-dark.png`.

## Sandbox preview screenshots (owner request)

- **What:** the first time a sandbox's player answers its health probe, `desktop/src/sandbox-preview.cjs` opens a **hidden, muted, sandboxed** window (no preload, `window.open` denied, navigation blocked) on that **loopback** URL.
- **Booting the game:** it presses the page's own Play/start button (`#start` or EmulatorJS's `.ejs_start_button`, each at most once) and waits for the game to boot.
- **Saving:** it crops to the game canvas and saves a 480px PNG under `userData/sandbox-previews/`. Later loads reuse that first-boot image.
- **Where it shows:** Studio "Active sandboxes" rows, Studio recent-project rows, and the top of the Worlds inspector. The pixel art stays as the fallback.
- **Guards:**
  - non-loopback URLs are refused;
  - concurrent requests share one capture;
  - a frame that hasn't been drawn yet (flat or neutral two-colour) is retried and then dropped, never saved;
  - at most 3 attempts per sandbox per session;
  - any failure falls back to the pixel art.
- **Network:** EmulatorJS pages fetch their core from their CDN when started, exactly as they do when a person presses Play.
- **Real-app check:** isolated profile, real Kiri status. Two sandboxes were running at check time. Two first-boot PNGs were saved (`after/sandbox-preview/first-boot-*.png`): the NES title screen, and the SNES game's boot logo. Five preview images appeared in the DOM, and the Worlds inspector showed the preview (`after/sandbox-preview/worlds-inspector.png`, `studio-active-sandboxes.png`). Harness change: `scripts/capture.cjs` now runs its steps only in the first (main) window, so a hidden preview window can no longer hijack a capture run.
- **Tests:** `test/sandbox-preview.test.cjs` has 5 tests covering:
  - the window options and mute;
  - pressing only Play;
  - cropping to the canvas;
  - capturing once;
  - refusing non-loopback URLs;
  - sharing concurrent captures;
  - blank retry and the attempt cap;
  - the IPC, preload and renderer wiring.
  The preload contract test now lists the two new bridge functions (`getSandboxPreview`, `captureSandboxPreview`).

## Sponsor links (coordinator addition)

- Two real anchors with `target="_blank" rel="noreferrer noopener"`, an `aria-label` and a `title`:
  - `#rail-kofi` → `https://ko-fi.com/enzojuniorvezzaro`
  - `#rail-sponsor` → `https://github.com/sponsors/EnzoVezzaro`
- The icons are pixel-style inline SVGs (a coffee cup and a heart). No dependency was added and nothing was downloaded.
- The visible labels are localized (`rail.support`, `nav.kofi`, `nav.sponsor`). English: Support / Ko-fi / Sponsor. Spanish: Apoyo / Ko-fi / Patrocinar.
- The links sit after Library and before the Settings group. No rail item was removed or reordered.
- The main window still denies every `window.open` and every navigation. `sponsor-links.cjs` passes **only these two exact URLs** to `shell.openExternal`. Look-alike hosts, other paths, http and loopback URLs are still denied, and unit tests cover each case.
- **Real-app check:** the harness stubs `shell.openExternal` so no browser opens, then clicks both anchors in the renderer. Result: `openedExternally = ["https://ko-fi.com/enzojuniorvezzaro","https://github.com/sponsors/EnzoVezzaro"]`, and the app stayed on `index.html`.
- Both icons are visible in the rail on every after frame, for example `after/light-1280/01-studio-home.png` and `after/dark-1024/01-studio-home.png`.

## Tests and checks

- `node --test desktop/test/*.test.cjs`, run with `GAMECOMPOSER_PYTHON` set to the repo venv so the bridge tests run instead of skipping: **327 tests, 327 pass, 0 fail, 0 skipped**. That is the 303-test baseline plus 24 new tests: `opus-pages` guards (logo variant included), 5 `sponsor-links`, 5 `hardware-art` and 5 `sandbox-preview` tests.
- Python registry suite (`tests/registry`, run with pytest via `uv`): **67 pass**, including 5 new cover tests.
- One existing assertion changed: `design-3refs.test.cjs` now asserts that the Settings decoration is *absent*, because the owner asked for it to be removed.
- `npm --prefix desktop run check`: **clean**.

## Not changed / reported instead

- The voxel stage fix is a CSS brightness lift on the canvas. The three.js lighting code is untouched, so there is no logic change.
- The breadcrumb's project count ("3 projects") is not translated in Spanish. This is a small i18n gap that existed before this item.
- The number of sandboxes in the Kiri listing grew while this work ran (13 → 16), from activity outside this worktree. This run never created or started anything: the QA launcher blocks `up`, `stop` and `down`, and Create was never pressed.

## Open decisions (owner)

- **Cover for a game with no uploaded cover:** fetch boxart from a public source (for example the libretro thumbnail sets on GitHub, which would send game titles to GitHub and only works for known commercial titles), or grab a frame by running the game headlessly (works offline and for homebrew, but each emulator needs its own capture path: NES first).

## Frames and SHA-256

Paths are relative to `desktop/docs/screenshots/opus-pages/`. All frames are 2× device-scale captures from the real app.

| Path | SHA-256 |
| --- | --- |
| `after/dark-1024/01-studio-home.png` | `19ae59e66be42c4aff68fb1eb3ee8e17e6954ce58d5696c6aa338b990891a9b1` |
| `after/dark-1024/02-worlds.png` | `3a2af81ce354a4852902f79135183a91f7813f4abf8859a48b78736cd5f45dab` |
| `after/dark-1024/02b-worlds-phone-menu.png` | `ba7fbcaf91ee30a65d5066e65c2980c936fbbe353e82b0dedf2fd81cf29eed5c` |
| `after/dark-1024/03-discover.png` | `1beedb1e4cf90c2aaccd97f53cda3881e8e8234a6f1cca2e3d9a43d395da8699` |
| `after/dark-1280/01-studio-home.png` | `f7c4ab2519a2675ba5c5e02cb5e171816e26f09bdf3a6004c2761945c25f0c72` |
| `after/dark-1280/02-worlds.png` | `b56ab44596569864b880d2db75231f08d17d66dbb70c6ba577eb6ba64c326599` |
| `after/dark-1280/02b-worlds-phone-menu.png` | `6336c606cc1fc0c9d375a1fd7cbe16070a959c312739bc89fbdf38545b75c95c` |
| `after/dark-1280/03-discover.png` | `c34f25f86e125a92d5fe184fe9344dd9bcd4cddd1a246197377f4e8c894e666f` |
| `after/dark-1280/04-discover-detail.png` | `02870d52b64eac8b2b44d5e36c52755acc61a6a79c7254d4d5022bef1b4a4809` |
| `after/dark-1280/05-library-consoles.png` | `dd7c8bf4ec2071884c975a519a38aed6f0272a883df2a435804c43c7ba9a6550` |
| `after/dark-1280/06-library-games.png` | `0f91cdd8b83a01ebdab63b8cc259cfb6a156ca2e0463543a32a86d8a97d6f460` |
| `after/dark-1280/07-library-controllers.png` | `f55a888fd8e4ae0e934448c9d9cda29bb967c113459cfb6272ee9ac29a38bbdd` |
| `after/dark-1280/08-create-select.png` | `7e970a8f0dbda8165467765a3768cb8d506d511b1fcf86de6d884042775dd428` |
| `after/dark-1280/08b-create-url-n64.png` | `ad363e5986118440e0e00ad41ec8f88bf57543a7fb327239ed5f3d54a8859046` |
| `after/dark-1280/08c-create-library-source.png` | `e9d5c5f847207780850e32c071c2ca695231ce681d7eea8f058812f870e5f847` |
| `after/dark-1280/09-create-configure.png` | `2fc3d0b993d550ea9f9913f920bbf7f69b94bdd611746d05078348af8cd4515e` |
| `after/dark-1280/10-create-review.png` | `6a6bc40394bc7fa11cdce31c81da827b0ff79394b58fdac0eec0142f506ff8dd` |
| `after/dark-1280/11-manifest-editor.png` | `6310d1e15ba888c4e1cf44ed1422d08cb75e30cd32b5d7fbbdcfaf67dcc540e4` |
| `after/dark-1280/12-settings-01-appearance.png` | `527d8a7b84ee717a38317c950d4023f80dbb72782220f17922a7cecdeb7464ae` |
| `after/dark-1280/12-settings-02-language.png` | `722564fe306cb80cd3aea0de55bb083a4026140b85c5f26e35ccd170b936c352` |
| `after/dark-1280/12-settings-03-runtime.png` | `57926eb36ba34e02e6f31886a7df34cdbd7b7016bb3d0defae07cd9a971ef46a` |
| `after/dark-1280/12-settings-04-registry.png` | `5dcc674d0cac026018bbd6d3bb598584353006e8560dd349cf1ada05af74ebbc` |
| `after/dark-1280/12-settings-05-library.png` | `0ecffe2bc09ee5797cc963bf8e5388673dad59cd8d2dfc6f6ca173a8e38b8ae2` |
| `after/dark-1280/12-settings-06-sandboxes.png` | `5b0d6cce5a9ba5110c3ef3195c7f3690a169389c6ae16da21de72c51d44b6376` |
| `after/dark-1280/12-settings-07-controllers.png` | `bbd10e8dd12b73a3f768e4251e9b819441550ecb0e7f54b298afd2b815d25ca6` |
| `after/dark-1280/12-settings-08-menuBar.png` | `6a41d7d5df4de5f0c88b7f04b7ec550c3399c60d3c54835280548fac3f4047af` |
| `after/dark-1280/12-settings-09-about.png` | `db4b31d5b7d56bd5f51e66c979ec8bc0c6fb8ec55f0a8be282b52b0ba95add4d` |
| `after/dark-1280/15-discover-empty-filter.png` | `72f30dd382262fd48c24208d7379e9dce8d4c678b818f3656a3cba45f1d9d628` |
| `after/dark-1280/15b-discover-filter-consoles.png` | `de8ba4ae8abb6090301e4512dc8d13ed75c085a68e0047758d96da543068e928` |
| `after/dark-1280/16-tour-step-3.png` | `1f4be093e98090822f5b8ff92d5a8e18459b26afbad1486ebe9bd099daff5c90` |
| `after/dark-1280/16a-tour-step-1.png` | `489fefe0ad81806bcf3b461759a6a3b481d0dccd0bb5a86639cb9af7e559f7d1` |
| `after/dark-1280/17-studio-lower.png` | `da403aa747f110f9ee5676b8e403656fecb40c411c5110c5276e01979b183f64` |
| `after/es-1280/01-studio-home.png` | `e8bd83fb13913f7c3bae12142edfaa6b55275dcac2999325902e35e3f60ba7e3` |
| `after/es-1280/02-worlds.png` | `6d563f39eccadb91086b5d3fb100fc3323ccde22003e414f7cabcf7fd73e7971` |
| `after/es-1280/03-discover.png` | `de5a0f668b15e036cb02af45bf678acf7a7a62ef898111356c508463daa2f423` |
| `after/light-1024/01-studio-home.png` | `a00c662d91acd5a220099dc84efb649909e8bd0a975995906859719fa88c0ace` |
| `after/light-1024/02-worlds.png` | `95e13e3b33b63b7df239be7d699ff7e8e3a74655ea59cafea61c8f3833987742` |
| `after/light-1024/02b-worlds-phone-menu.png` | `27f625924121475f3bfcbae260c549ea022453bc7f0270bcf348df9d4556db67` |
| `after/light-1024/03-discover.png` | `d5c23cce0092d7b57570b3e9f63471493ed0cda62657fe43de9061f521a79863` |
| `after/light-1024/04-discover-detail.png` | `b69c3b6aaf327750042c58115fc348970d183a74ebde28ce1adffe244dff1bf0` |
| `after/light-1024/05-library-consoles.png` | `1037069e289981b0eb4e010a79a4bf91f0f8bce15248c40ae5ee948a9a48e5ab` |
| `after/light-1024/06-library-games.png` | `7eff026a01da3bf2d3852f0f5318ce52645417c096bf008a3342724ba8cdf0d6` |
| `after/light-1024/07-library-controllers.png` | `ec9c2adbe8904da0b6d47f7921dee650e4c25759b2850e5b3430c149328cf98c` |
| `after/light-1024/08-create-select.png` | `df0408a0a226fd07063dc7d9928d241e97c5ef76ea5b335dd245ac7e9f36f35d` |
| `after/light-1024/08b-create-url-n64.png` | `cbea0aa6110ea21da200edc9be3631ccc56e6f11a36588e63f6e445872fbf1fc` |
| `after/light-1024/08c-create-library-source.png` | `f9ea9730a10b56af686d6b4b256447d390c26be45943f572737702c57d678b64` |
| `after/light-1024/09-create-configure.png` | `e0c6027d067a860087ad12bd63789ec844c27c2a25939376182e54dfc422fa13` |
| `after/light-1024/10-create-review.png` | `05189cf206bbe24c4fffc5505417e423b595cb70b034cdbd1c0d39c8c93e5751` |
| `after/light-1024/11-manifest-editor.png` | `429d5c5f1224d09cf12fabbfaff0ff999e5c9dabb03eb6b594a26eb7f120365a` |
| `after/light-1024/12-settings-01-appearance.png` | `fe78a6d1b96eb0f81bb6b6407eaad8b8e918369b71c05941c95e2025707e5ba8` |
| `after/light-1024/12-settings-02-language.png` | `802f2409f6c481edd9747c63b4637bb8d99fa4512d031e85f05695b41cd3c01f` |
| `after/light-1024/12-settings-03-runtime.png` | `0494221b11d2680ed50e1686ce6a774e9cd52de5f769b539a279b580a5c91f02` |
| `after/light-1024/12-settings-04-registry.png` | `c38b1a783548fae431ecf0fafcddf910d25400713c61664131068cb50a09d1f8` |
| `after/light-1024/12-settings-05-library.png` | `cd62dc696617bdf6251fa94b6aa9e2b6adc711a72109f8e84c3d10a26c79e8ce` |
| `after/light-1024/12-settings-06-sandboxes.png` | `a1e58f3b79eca9370f4a49dbceb6905a77e044b2c9fbd9cbddf7e77e9e66a513` |
| `after/light-1024/12-settings-07-controllers.png` | `7d5d57ef1ffe7002d158616d183204dcd7de7ca8043ab3ad2032a66af1a22a5c` |
| `after/light-1024/12-settings-08-menuBar.png` | `19424e504494e5e6c5247e7e4f5800f9f35760529496c32d336fa714cbd372fb` |
| `after/light-1024/12-settings-09-about.png` | `7ffbe774ecfdde031c84f953a577c4b996bc58b515a054b47d4457fd12a15d83` |
| `after/light-1024/15-discover-empty-filter.png` | `33bbaf3f3c9635af78813a4fca699ac14ea5b0af6ea1fc93524c96cc93983ee5` |
| `after/light-1024/15b-discover-filter-consoles.png` | `11524815cd9af65cd33d2c0c989bbad5d0fac582e80b73aba8fc05c13d1cb96a` |
| `after/light-1024/16-tour-step-3.png` | `0b47229bed0ecc792f4365f9fb76307983d79451f58fbde971f216abbe637485` |
| `after/light-1024/16a-tour-step-1.png` | `08bb0ceccf5d916056b969877fea464cacdfcbee4fc2439bbd7004345f4862e3` |
| `after/light-1024/17-studio-lower.png` | `b58471e357d48f219679eab2651d1e72022387930facd0466eba35ffea44aab8` |
| `after/light-1280/01-studio-home.png` | `051b8f0be976c98221f998cb66e085842315d46d5a32d5a77987dcc4387ba911` |
| `after/light-1280/02-worlds.png` | `1c8c4aab4bdf06be46016f35aec5e276c02a756aae549444151bea9c52bbffc4` |
| `after/light-1280/02b-worlds-phone-menu.png` | `2f93b8a5c2813964f030c83d6e1ccb838b91fea8b41c5f105a361731d83d3fe8` |
| `after/light-1280/03-discover.png` | `d470a31354e709df25236fdb94a439aaf8b9427541dd1d71dfda7e9cb9b84caa` |
| `after/light-1280/04-discover-detail.png` | `6cc76563feee6daea0191c66f02b11a5c569aa4d6896c8a1c51bf1a3f3b8aa37` |
| `after/light-1280/05-library-consoles.png` | `6e866a34930529547a7d2d7b0657510f00fd072915113cd494d701a43f501ebf` |
| `after/light-1280/06-library-games.png` | `22a08c98e65bea5d71b211d6048fc83cba0767e206c139a38cdee3fdb09ab8de` |
| `after/light-1280/07-library-controllers.png` | `806cf9bb58d558d7b8001238457b3f7ebc8063a59d77aaa100e0d7182dc0db45` |
| `after/light-1280/08-create-select.png` | `a8a8585adffaa56bb68933c535943fe050b8a6e981044be2edcfb2e1c803f930` |
| `after/light-1280/08b-create-url-n64.png` | `5078e56c7f055065de1cdb2919af937d718bc4cd70b03ad1953366588e507af3` |
| `after/light-1280/08c-create-library-source.png` | `e2547b412705800b97842fb869ec78fea6b896b8f48e8ac9caa196a4139fbbfb` |
| `after/light-1280/09-create-configure.png` | `3efb0b7dd0f7507200c97999706577ff24feb18c987d393a9322c557ad443b6b` |
| `after/light-1280/10-create-review.png` | `29fcdead5a8427d17cf153fa40817418323cd8bf10eda1100fc6eb7fb90e8851` |
| `after/light-1280/11-manifest-editor.png` | `280c5b506ab8f2af127825aec590650ac676050b6366cf9d058cadd91184f5d6` |
| `after/light-1280/12-settings-01-appearance.png` | `f72169ebe0dd94c368a7a47b4c2300540ce8ab7c7c9bc09ff09e5defcb8a7823` |
| `after/light-1280/12-settings-02-language.png` | `4e213568d2c13efe0863c6321cf3919d837777ed3b3d333ee615c1d5ae604375` |
| `after/light-1280/12-settings-03-runtime.png` | `ad70a64fee84559b1239df1c93e75c3e4b507a2682d8189a903c0f9a4eafb1f6` |
| `after/light-1280/12-settings-04-registry.png` | `31bee9657a8655ad81b0865892c77056d299050a8d566b87f91766d7a91c18a9` |
| `after/light-1280/12-settings-05-library.png` | `c31c00ff823d8d33a931e62400cbe97fe444072f34f1ac9c487d3f35c75a3fb3` |
| `after/light-1280/12-settings-06-sandboxes.png` | `7538a3290e08cca879a38b777f4ddccac9e89b358b35635bb4a9814fa7540c4c` |
| `after/light-1280/12-settings-07-controllers.png` | `5cc0a11c6bbccc05faa1806630da2a791927bc5061eb36054bbe30f3dbf1ed84` |
| `after/light-1280/12-settings-08-menuBar.png` | `6a17868e2f6a6b83bd7eedb6282072b7e182c68b14a50a23d23228dbdf757a0e` |
| `after/light-1280/12-settings-09-about.png` | `b69f72164f3993aef08c2462ae87e8a641878ce2436b264b487662ae81406942` |
| `after/light-1280/15-discover-empty-filter.png` | `192dc1221e3ae8f203e37a3f36db365b13324a4c4ed5fc801ca453048450f1a5` |
| `after/light-1280/15b-discover-filter-consoles.png` | `c6cd1d910c122d95cbd2a926c8b55ed48656060536bb2b22040def619ab5bb88` |
| `after/light-1280/16-tour-step-3.png` | `350a444103d99b39e1c54ed528ab74913e2a79373e4db113cbc1ef44188692b9` |
| `after/light-1280/16a-tour-step-1.png` | `ae5e67f1d2c1b73988dbe0506ff8508b2d1a7507c479d70fbeb975fd6434f0df` |
| `after/light-1280/17-studio-lower.png` | `bca9fb263ed772c5c3a9323c66dc6a96462a16ce2ae2401386ceb270e9b252b3` |
| `after/logo/rail-dark.png` | `b2edc23b921de5e98a9d205431aa53af99d7aa4841b7f5a441c1027f5e10b088` |
| `after/logo/rail-light.png` | `4877195979e3c44440eb71c0ea2949d292ddac75bfa3f8209c6aadfc008bfceb` |
| `after/player/player-overlay-hidden.png` | `4003f827eaec3f241884ce15ef1e2639b23bfcbe0fa6e880d7199843a0e6db61` |
| `after/player/player-overlay-visible.png` | `d405a71a3e58c9c18620c22c44e3ba09c095dc081bbe28e6bfdf323a94ec9a60` |
| `after/reduced-motion/01-studio-home.png` | `d494d2571760ba46dfc43241814d9e9b2799fb3bb074c2631aa7dea7512df083` |
| `after/reduced-motion/02-worlds.png` | `d34950a3920fc3c81163fcd3056dfa03cb7e673dc139ef9f20bdc0198f9631ce` |
| `after/reduced-motion/02b-worlds-phone-menu.png` | `7ebf122ff36366f8e2d3a3d0f3c017332435208820a910ae13ec80d36dce3303` |
| `after/reduced-motion/03-discover.png` | `6391b366f462ec430ae643384fe7fdee3ec1ee848212e84b9e3fd1c36dec5921` |
| `after/sandbox-preview/first-boot-1.png` | `f4df0c836dff836c3e54a10f5b355e7efa797e07d1f5cc74b6337a6b3c3f64fe` |
| `after/sandbox-preview/first-boot-2.png` | `82c82fdcec6ebab75c06e663b98d4a897c8e60fe8c703c05cdebde0ecb2ffab6` |
| `after/sandbox-preview/studio-active-sandboxes.png` | `1a7d0847e21c157a1fbdeab4b1e3ed54e8ab1385b346e7afb80ab6b0e2780314` |
| `after/sandbox-preview/worlds-inspector.png` | `df6b53dc3e44ca56b0e858c16b400ea029e24901a8f9c07cea8a090fba606e43` |
| `after/settings-roundtrip/after-reset-appearance.png` | `e9a97e9ff46243f3a4348cac21bdf05e07596cad5f69a3b46e9f272cb5c1fee6` |
| `after/settings-roundtrip/change-about.png` | `c99f25ba10c3262f719d9608df31a55f07a44e931957f676fb7c2f1279f88b82` |
| `after/settings-roundtrip/change-appearance.png` | `2fe25ccc009727c8085a2c204de973b3144bc4974e5ab9d316b7362ce53c7b75` |
| `after/settings-roundtrip/change-controllers.png` | `86300a16abfc715e2bae2b93869f4790fa60160594edd9c6c4fbbc351764a80b` |
| `after/settings-roundtrip/change-language.png` | `9c7cc2e8a9081f14215cf3aca9f1710a805507b3530400d071d38202a5a94b1a` |
| `after/settings-roundtrip/change-library.png` | `3b2c5ea254af9d44d569e56fa8431924f4537251d1df39ace3eacbc6ea75f216` |
| `after/settings-roundtrip/change-menuBar.png` | `2ee476991b1084da6bc56695f3cabc6ad4aba9b6141cef492644c6565d25fdb9` |
| `after/settings-roundtrip/change-registry.png` | `d668e409500591ea6e971ae614a8399c2f0bbed0651b96c941622ad7f0f225b3` |
| `after/settings-roundtrip/change-runtime.png` | `88760510371c35a5f925789b0b79c7106261c7c327f4eed34d16357364a75980` |
| `after/settings-roundtrip/change-sandboxes.png` | `0c530c0be933ac1bd4eb5669db5b29c80d2d602136dd41f9026dcc8c76187757` |
| `after/settings-roundtrip/relaunch-about.png` | `15be6825aff0fbf03ac5cea0970e83c61de985e365d6d08d395573adc9d6770e` |
| `after/settings-roundtrip/relaunch-appearance.png` | `141d7ba35b7c59f4635c9413dd2ad943c31687869edfb44f1e013d45ad552651` |
| `after/settings-roundtrip/relaunch-controllers.png` | `bd7d375e896b2c76ed34a1afc209e5d311f5b6bf7db6f370b4bcb798988c4338` |
| `after/settings-roundtrip/relaunch-language.png` | `bc3a12ee045ceb17eda7658d7bb0975bd6befbd0a62464437ace10838e49bd52` |
| `after/settings-roundtrip/relaunch-library.png` | `449715093acb039e07ac03a4ba24218530db4bf983342af6eadf56d92c9e9c8c` |
| `after/settings-roundtrip/relaunch-menuBar.png` | `8fb1a382bcc8cc29d152b66f15890d5ef94bbb18d5d820ea03b39064d3dc4ba9` |
| `after/settings-roundtrip/relaunch-registry.png` | `aafa66e48082e025a0de3701911e314cc85001816b73e790e56861c7ec4333bd` |
| `after/settings-roundtrip/relaunch-runtime.png` | `bce557cf44dcde1119c191b1ecac60c194121d350b2326b0012f81d50cfcece3` |
| `after/settings-roundtrip/relaunch-sandboxes.png` | `3bfc73c721ff9434b62b44c41c0b0cbea98c74fe8d936c2f02776b23e327cb75` |
| `before/dark-1280/01-studio-home.png` | `c6815bf8fc4026e43ed2da0c16ddd187ec92c6bf11c39100beb65a3c6ed128e2` |
| `before/dark-1280/02-worlds.png` | `a80f9f7873c6e4a76fb9b00a64ee184c6e886a75e2e4e4bd991861a3e078736d` |
| `before/dark-1280/02b-worlds-phone-menu.png` | `6a8d7db2e40aac0924fb43351e37237069598c6c0d7d0dcf70631d8b833fe9d2` |
| `before/dark-1280/03-discover.png` | `8dd52e813de905e0dee3da8375a9e7de47b34b30bd7789925d62a1b7df307f9e` |
| `before/dark-1280/04-discover-detail.png` | `07d4a80cdad8c6c3f145884f6d13ecbef4602f45ce302e43cfbb7c7422d541cf` |
| `before/dark-1280/05-library-consoles.png` | `f01647ab54eb2d2d1af7687c9208528c3009dfa31daeafa32fc63f21a7c83517` |
| `before/dark-1280/06-library-games.png` | `e8822e15c764f573cfed563fe0be809d133577eeb9d3418a516e61bf6fe0be4e` |
| `before/dark-1280/07-library-controllers.png` | `c4df9a9f5353d822cff98d7c3d202b7ebfe7f030d75259f4cec004c660e0f36a` |
| `before/dark-1280/08-create-select.png` | `ccb1a4e6046fb078519af0d98a95cd61237b710427eb574728ec691cf8fc46ef` |
| `before/dark-1280/09-create-configure.png` | `e194cfc2cb1a58dd7e5c252bd7035c0867e157f61ae63616a1035a36b59cdf39` |
| `before/dark-1280/10-create-review.png` | `88f938d1b912d056a3a24e10f928e31a500e4c56e43b5e64f62e845d651b87ae` |
| `before/dark-1280/11-manifest-editor.png` | `73a07bc24580513479bc6b5d57605ac21e0bf576f6628c69a8b20a7bc770ae2f` |
| `before/dark-1280/12-settings-language.png` | `6660e9699209fe446d0aa0649e3de5efd0bdc3a29c165c14105e3ba87d7842c1` |
| `before/dark-1280/13-settings-appearance.png` | `0a675a595737f1671ca7d158751eaa08e3a5921961d6a20bb6b994d2293dbe4f` |
| `before/dark-1280/14-settings-about.png` | `f7b0121a1020429552c3b4befc1a2be313ece7931778425417d437dea02b2f37` |
| `before/dark-1280/15-discover-empty-filter.png` | `9867d3fc4fb2b7832365f87a3bc90cb2ca76d5fe0c44ba9293dec0539c3441eb` |
| `before/dark-1280/16-tour-step-3.png` | `d5ad97fd136480e621f6729349c012b6f5a5d7994232d3c543ad355574ed790d` |
| `before/dark-1280/17-studio-lower.png` | `4f07d573e473db5152ad44fd54656537cf981678a1e6b1a5e87e035c69d7c3b4` |
| `before/light-1280/01-studio-home.png` | `70bf1a06969d1dff7481f304337fa665a2d86bffc04343b68bd55e08dd7226c4` |
| `before/light-1280/02-worlds.png` | `851567f03ad5af57c8999f48afa2df1c887ca1bb54db03bdcf13f9e0ceb9349e` |
| `before/light-1280/02b-worlds-phone-menu.png` | `13e36ff22140069f0c9e9475514afa1c78b417e6d0a3569829e28824298ec588` |
| `before/light-1280/03-discover.png` | `cd293f59c96be1d647337646537afbb02036b03dd51d8896a2b7ab141354bb92` |
| `before/light-1280/04-discover-detail.png` | `9c00a3a43a911336d871fcb48ff338753737910446618eb32b94baec04e637e7` |
| `before/light-1280/05-library-consoles.png` | `d5eac4217044b6441e79b5806b0504842858d290356a55865203e0983465d43c` |
| `before/light-1280/06-library-games.png` | `5587fcb4b4164007d429a601129f1abe16c5b3b9b6d5a729c8f20952e11d64d7` |
| `before/light-1280/07-library-controllers.png` | `b49cadaca500be0373b4a3c550d3573e31a3ec0c957c26ca1a88161072a619a1` |
| `before/light-1280/08-create-select.png` | `9bb80808a2b8bb08edacaa72a067b189e0149f973300261bd7f84ad3962629ab` |
| `before/light-1280/09-create-configure.png` | `d11cb606949bcaefd221c2d10f5db9ac99341ba4aa35f8601f78e049bc014d46` |
| `before/light-1280/10-create-review.png` | `b622e807c2217590e3a75ecee85e09006903f41d5486d48ff386f13160e3a505` |
| `before/light-1280/11-manifest-editor.png` | `5aa4a18ac65d8bee0a8c7304e6aa84df37a4a7128cf301901019ef4cbf9f72d3` |
| `before/light-1280/12-settings-language.png` | `def237edc03e509e561410f79ba4f564b045d9015b3e7c632faae05021a20e34` |
| `before/light-1280/13-settings-appearance.png` | `c028b2122ace449e192df2d969b31c1cc4faf734e176728f55f35248071d763d` |
| `before/light-1280/14-settings-about.png` | `979e82b6f832b4cb88e41f3ee18d78ef0fa6a633e04427d501e5cb8ea127c0e8` |
| `before/light-1280/15-discover-empty-filter.png` | `23b2b34e448bc96859258104b988c73a5bb420706ffa971550389aa9441384a7` |
| `before/light-1280/16-tour-step-3.png` | `80cd5bbd307b20432369c2ab618901d8412bce829e6c07fffd3809d110d4944d` |
| `before/light-1280/17-studio-lower.png` | `3479e2a583dbdc5910a00e4076c2946f41aa267fb56fb311c826f8b1470a922a` |
