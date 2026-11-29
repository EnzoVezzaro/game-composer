# N64 URL sources (gopher64 + Super Mario 64)

Additive support for entering an **emulator URL** and a **game URL** in the
Create wizard. NES and SNES templates/library/local flows are unchanged.

## Pinned assets

| Asset | URL | SHA-256 | Size | License |
| --- | --- | --- | --- | --- |
| gopher64 v1.2.4 (Linux aarch64) | `https://github.com/gopher64/gopher64/releases/download/v1.2.4/gopher64-linux-aarch64` | `738390197d834093246d1055b578399c7935a873b855edf5a4a442c57012144b` | 55,385,392 | GPL-3.0 (GitHub repo license: `gpl-3.0`) |
| gopher64 v1.2.4 (Linux x86_64) | `https://github.com/gopher64/gopher64/releases/download/v1.2.4/gopher64-linux-x86_64` | `d8d342936d5178ec9eccf7e9d793ae11b8fae57c9b98481d65cc3542901d9ab3` | 60,960,792 | GPL-3.0 |
| Super Mario 64 (USA) | `https://github.com/jb1361/Super-Mario-64-AI/raw/development/Super%20Mario%2064%20(USA).z64` | `17ce077343c6133f8c9f2d6d6d9a4ab62c8cd2aa57c40aea1f490b4c8bb21d91` | 8,388,608 | Unknown (user-provided URL; not claimed as freely licensed) |

Digests were computed from the bytes actually downloaded from those URLs.
No other ROM was downloaded. A second entry with the same digest for the same
kind is deduplicated in the SQLite catalog.

## How it runs

- `gamecomposer/local_catalog.py` merges an `n64` console, an `n64-pad`
  controller and a descriptor for the game URL into the catalog when the
  default pinned registry is used. The remote `index.json` and its SHA-256
  pin are not modified.
- `sandbox.composeFromUrls` previews a manifest with both URL sources pinned
  (`sha256` + `maxBytes`); `library.inspectUrl` computes those pins on demand.
- `sandbox.createFromUrls` fetches both assets, verifies digest and size,
  stores them in the content-addressed library store, writes catalog rows with
  `provenance = 'url'`, and creates a Kiri project whose manifest uses verified
  **local** asset paths. Launch needs no network.
- `examples/n64/image/` builds an Ubuntu 24.04 Linux guest: Xvfb + Mesa
  lavapipe (gopher64 needs `VK_KHR_surface`, missing from plain Xvfb) + a small
  HTTP player. The player publishes real X11 frames as `frame.jpg`, a status
  endpoint, and an input endpoint that sends X11 key events to the gopher64
  window with `xdotool`.

## Capability evidence (real run, not a claim)

Command:

```sh
GAMECOMPOSER_PYTHON=/path/to/python node tests/e2e-n64-real/run.cjs
```

The script drives the real Electron shell (URL source → N64 preset → Create),
lets the wizard start the sandbox in Kiri, then opens the published player URL
in Chromium. Raw results are in
`tests/e2e-n64-real/artifacts/n64-e2e-report.json`; screenshots and frames are
beside it. `outcome: PASS` in that report required a rendered frame, a player
`<img>` with `naturalWidth > 0`, three acknowledged inputs and a changed frame.

| Capability | Status | Evidence / boundary |
| --- | --- | --- |
| Video | **PROVEN** | `player-before.png` / `player-after.png` show the actual SM64 splash rendering in the browser player; `frame-before.jpg` (23,313 B, SHA-256 `cf09689f…`) and `frame-after.jpg` (29,438 B, `670788cf…`) are the raw JPEG frames from Xvfb. `/status` reported `window=2097167`, `frames` increasing 31 → 44. |
| Input | **PROVEN** (delivery + visible state change) | Player button `A` was clicked and three `POST /input` calls returned `ok:true`, `x11:"Return"`, `window:2097167`; frame SHA-256 changed. A separate manual probe on the same wizard-created sandbox advanced the title screen into the game intro after four START presses (`manual-title-before.jpg` → `manual-game-intro-after-four-starts.jpg`). Strict frame-by-frame causal attribution is not claimed for the splash frame, which also animates on its own. |
| Audio | **NOT PROVEN (disabled)** | The manifest declares `outputs.audio: none` and the guest runs with `SDL_AUDIODRIVER=dummy`. No audio device, stream or capture was configured or tested. gopher64 itself supports audio; this setup does not claim it. |
| Saves | **NOT PROVEN** | Kiri mounts `./data/saves` and `./data/user`, and gopher64 runs with `cwd=/gamecomposer/user`, but no save → restart → load round-trip was executed. No persistence claim is made. |

Blocker found and resolved during this run: plain Xvfb has no
`VK_KHR_surface`, so gopher64 panicked with `Could not create window: Installed
Vulkan doesn't implement the VK_KHR_surface extension` (exit status 101,
`src/ui/video.rs:105`). The guest now installs Mesa `libvulkan1` +
`mesa-vulkan-drivers` and sets `VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json`
(lavapipe/llvmpipe). With that ICD the real emulator created a 640×480 swapchain
and rendered the ROM. No Kiri daemon restart or tunnel change was used.

The pinned remote NES/SNES registry and its SHA-256 were not modified; the N64
console/controller are merged locally only when the default registry is in use.
