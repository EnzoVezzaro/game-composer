# Phone controller over a tunnel — research and prototype

Date: 2026-11-29. Base: `origin/main` @ `46a2571`. Machine: the owner's Mac on the home network
(Charter router with the CUJO filter). Local commits only; no account login; no tunnel left running.

## Recommendation

- **Default: a cloudflared quick tunnel (`*.trycloudflare.com`) carrying WSS to a loopback-only pad server.**
  It needs no account, it gets through this router, it has HTTPS and WebSocket support, and it was
  ready in 6.5–12 s in every run. In the real app the measured phone → player input latency was
  21–25 ms p50 and 118–136 ms p95.
- **Fallback: the same pad server in LAN mode** (`http://<lan-ip>:<port>`, private source addresses only).
  It is used when cloudflared is missing or `KITTY_PHONE_TUNNEL=0`, and the dialog offers it as a button.
  The item-187 LAN bridge (`desktop/virtual-controller/service.cjs`) is kept as a last resort.
- **Not now: WebRTC DataChannel.** It is far faster on the same network, but with no TURN server it did not
  connect over public (srflx) candidates from this network. A no-account TURN does not exist, so it
  can only be an opportunistic upgrade on top of WSS, never the transport the pad depends on.
- **Kiri share: blocked here** (see below). Revisit if the owner allows `runkiri.com` in the router and signs in.

## Measured comparison

All numbers come from real runs on this Mac. The JSON is in `tests/virtual-controller-tunnel/evidence/`.

| Option | Account | Gets through this router | HTTPS | WebSocket | Ready time | RTT from this Mac (WS echo, n=100) | Teardown |
| --- | --- | --- | --- | --- | --- | --- | --- |
| cloudflared quick tunnel, QUIC (run 1) | none | yes | HTTP/2, valid cert | yes (wss) | URL 5.1 s, registered 5.7 s, reachable 8.5 s | p50 42.5 ms, p95 130 ms, min 29 ms | SIGTERM → exit in 43 ms; link returns **530** 1.5 s later |
| cloudflared quick tunnel, QUIC (run 2) | none | yes | yes | yes | reachable 8.3 s | p50 42.3 ms, p95 148 ms | exit 46 ms, 530 |
| cloudflared quick tunnel, HTTP/2 transport | none | yes | yes | yes | reachable 18.2 s | p50 38.9 ms, p95 130 ms | exit 142 ms, 530 |
| localhost.run (ssh -R) | none | **no**: `*.lhr.life` blocked by CUJO | — | — | URL in ~2 s | — | ssh killed |
| Pinggy (ssh -R, 60 min free) | none | **no**: `*.pinggy-free.link` blocked by CUJO | — | — | URL in ~2 s | — | ssh killed |
| Kiri share | GitHub login | **no**: `runkiri.com` / `edge.runkiri.com` blocked (`*.runkiri.cloud` answers, ~125 ms ICMP) | yes | unverified | — | — | — |
| LAN direct (pad server, lan mode) | none | n/a (same Wi-Fi only) | no (http) | yes (ws) | < 50 ms | ~1–2 ms local | server close |
| WebRTC DataChannel, host candidates (signaling over the tunnel) | none | n/a | DTLS | n/a | DC open 146 ms | **p50 1.6 ms**, p95 2.5 ms | — |
| WebRTC DataChannel, public candidates only (STUN, no TURN) | none | **did not connect** (ICE `disconnected` after 20 s) | — | — | — | — | — |
| WSS through the tunnel from a browser (same run as WebRTC) | none | yes | yes | yes | — | p50 43.6 / 47.8 ms, p95 133 / 144 ms | — |

How the RTT was measured: the probe's WebSocket goes Mac → Cloudflare edge (Newark: `ewr01`, `ewr13`,
`ewr14`) → back to this Mac's cloudflared → origin. A phone away from home pays phone → nearest edge on the
first leg instead of Mac → edge, so its RTT is roughly *its own distance to Cloudflare* plus this Mac's leg.
Cold HTTPS requests (a new TLS connection every time) took 112–279 ms, p50 157–167 ms.

Probes: `scripts/tunnel-probe/tunnel-probe.mjs --tool cloudflared|localhost.run|pinggy [--protocol quic|http2]`
and `scripts/tunnel-probe/webrtc-probe.cjs`. Router block evidence: `evidence/ssh-tunnels-router-block.txt`.

### Facts about quick tunnels that shaped the design

- **The URL is printed before the tunnel works.** In one run, polling the URL straight away made the LAN
  resolver (192.168.1.1) cache NXDOMAIN, and the link looked dead for the whole minute
  (`evidence/` first probe run; reproduced by hand). Kitty therefore waits for three things in order:
  `Registered tunnel connection`, then the name resolving **on 1.1.1.1**, then a pinned-IP HTTPS round trip
  through the edge to its own `/__kitty_ready` (204 + `X-Kitty-Pad: 1`). Only then is the QR shown, so
  the phone's first DNS lookup succeeds.
- The origin sees `Host: <name>.trycloudflare.com`, `X-Forwarded-Proto: https`, `CF-Connecting-IP`, and the
  remote address 127.0.0.1. The Host check is therefore real: anything else on the loopback port is
  refused.
- URL lifetime: the URL lives as long as the cloudflared process. Each start gets four new random words, and
  there is no reuse and no account. Cloudflare documents quick tunnels as a testing service with no
  uptime guarantee and a 200 in-flight request limit, which is far more than one pad needs.
- An empty `--config` file is passed so that a user's `~/.cloudflared/config.yml` cannot add ingress rules.

### Kiri share: what unblocking would take

1. The owner allows `runkiri.com` (and `edge.runkiri.com`) in the router's CUJO security settings.
2. The owner runs `kiri share login` (GitHub device code). Kitty must never sign in for the user.
3. Run `scripts/kiri-probe/share-smoke.sh` with `KIRI_PROBE_ALLOW_SHARE=1` to confirm WebSocket support.
4. Add a `kiri share <port>` backend to `tunnel.cjs`. Everything else (pad server, session, QR, sink)
   is transport-independent. Guests on other networks could still hit filters on `*.runkiri.cloud`.

## Prototype

Flow: Phone controller → modal → tunnel → QR → phone joins → presses go to the running player.

| File | Role |
| --- | --- |
| `desktop/virtual-controller/pad-session.cjs` | One-time 24-byte token (URL fragment only), 10 min invite expiry, single guest, failure budget (8) burns the invite, 60 s reconnect grace with a separate session id, 15 min idle end |
| `desktop/virtual-controller/pad-input.cjs` | Per-console button profiles (NES 8, SNES 12, GBA +L/R), strict message parser, injection script |
| `desktop/virtual-controller/pad-server.cjs` | The only exposed surface: `/`, `pad.js`, `pad.css`, `manifest.webmanifest`, `icon.svg`, `POST /join`, `wss /ws`, `/__kitty_ready`. Tunnel mode binds 127.0.0.1 only |
| `desktop/virtual-controller/tunnel.cjs` | cloudflared lifecycle, strict readiness, SIGTERM→SIGKILL teardown, stale-pid reaper (only if the pid is still cloudflared) |
| `desktop/virtual-controller/ws-lite.cjs` | Dependency-free RFC 6455 server side (masked, unfragmented text ≤ 256 B) |
| `desktop/virtual-controller/pad/` | Phone page: HTML/CSS/JS, portrait + landscape, D-pad with diagonals and slide, A/B (+X/Y/L/R on SNES), Start/Select, multitouch, `navigator.vibrate`, Wake Lock, reconnect with backoff, latency chip, PWA manifest (works without installing) |
| `desktop/src/remote-pad.cjs` | Manager: start/stop, timers, status, LAN fallback, kill switch `KITTY_PHONE_TUNNEL=0` |
| `desktop/src/phone-pad-ipc.cjs` | Tracks native player windows, injects presses, game exit → stop, `pad:*` IPC, overlay button binding |
| `desktop/src/player-preload.cjs` | Player window: one call, `kittyPlayerHost.openPhoneController()`; no arguments cross |
| `desktop/src/phone-pad.js`, `styles/phone-pad.css` | Kitty modal: QR (local encoder `qr.cjs`, shown as a data: image), link + copy, "Public link" badge and warning, countdown, waiting / connected: <device> / reconnecting / closed reason, Disconnect, Close = stop |

Input path: phone → `wss://<name>.trycloudflare.com/ws` → cloudflared → pad server (127.0.0.1) →
`webContents.executeJavaScript(injectionScript(b, down), userGesture=true)` in the native player window →
`KittyPlayerShell.adapter.press(b, down)`. That is the exact adapter the overlay, keyboard and gamepad use:
stream → `{t,b}` on the container socket, jsnes → `jsnes.Controller`, EmulatorJS → `EJS_CODES` → `simulateInput`.
START on a game that hasn't started clicks the overlay's Play (as a user gesture, which EmulatorJS needs).
The player window now has `backgroundThrottling: false`, because the Kitty window may cover it while a phone plays.

Entry points:

- **Worlds → row → Phone controller** (Kitty UI click): the modal opens and the link starts at once.
- **The player overlay's "Phone controller" button**: shown on every engine (added when the page has no
  button, and it takes over the stream page's LAN-only `vc-player.js` button). It only opens the Kitty
  modal. The public link starts when the user clicks **Create internet link** in Kitty, so a page can
  never open a tunnel on its own.

Lifecycle: start on click; stop on Close, Disconnect / Stop sharing, game window closed, invite expiry,
idle, too many wrong tokens, tunnel process exit, Kitty window closed, and app quit (`before-quit`). A crashed
run's cloudflared is reaped from a 0600 pid file on next start.

## Verification

### Unit tests: `desktop/test/remote-pad.test.cjs` (29 tests)

These cover the token format, uniqueness and single use, the failure budget, the 10 min expiry, idle and
reconnect windows, profiles, and that the logical names match `shell.js` `BUTTON_NAMES` and `EJS_CODES`. They
check the strict parser (save/load/unknown are rejected) and that injection reaches `adapter.press` / Play.
The server tests cover: loopback-only bind (refused on the LAN IP), 404 for `/player.html` `/rom.nes`
`/stream` `/qr` `/health` …, Host refusal before and after the tunnel host is known, Origin, JSON, 401/409/410
on join, the WebSocket session, Origin and subprotocol gates, release on disconnect or on a forbidden message,
same-phone reconnect, the flood cut-off, and LAN mode. Further tests drive the tunnel with a fake cloudflared
(argument isolation, readiness order, timeout kill, SIGKILL escalation, missing binary), the manager
(off until start, public link and QR, sink, disconnect, expiry, tunnel loss, kill switch) and the IPC glue.

### Real end-to-end run: `node tests/virtual-controller-tunnel/e2e.cjs`

Report: `tests/virtual-controller-tunnel/evidence/e2e-report.json` (tokens redacted), log `e2e-run.log`,
and screenshots `*-modal-*.png`, `*-phone-*.png`, `*-frame-*.png`.

The run used throwaway Kiri sandboxes (templates 02 and 07, removed afterwards) and the real Kitty app with an
isolated `--user-data-dir`. The phone was a separate headless Chromium with an iPhone 13 profile. It opened
the **public** `https://*.trycloudflare.com` link, resolved through 1.1.1.1, so its traffic went out to
Cloudflare's edge and back. Touches were sent as CDP touch events.

| | stream (jsnes in container, NES) | EmulatorJS 4.2.3 snes9x (SNES) |
| --- | --- | --- |
| Entry | Worlds row action | Player overlay button → Create internet link |
| Exposed before the click | no cloudflared process | no cloudflared process |
| Click → QR shown | 6.5 s | 7.1 s |
| QR | decoded by macOS Vision, equals the link | same |
| Paths through the live link | `/` 200; `/player.html` `/rom.nes` `/stream` `/qr` `/health` `/frame.jpg` `/vc-player.js` 404 | same |
| Token in the phone's address bar after joining | removed | removed |
| Second phone with the same link | "Already in use" | "Already in use" |
| Modal | `Connected: iPhone · Safari` | same |
| Presses that reached `adapter.press` | 19/19 matched (A, B, LEFT, RIGHT, START), multitouch overlap seen | 27/27 matched incl. X, Y, L, R; EJS `simulateInput` ok 26/27 (one START "play" click) |
| Phone → player latency | p50 **21 ms**, p95 118, min 15 | p50 **25 ms**, p95 136, min 17 |
| Pad latency chip (WS ping RTT) | p50 52 ms, p95 262 | p50 52 ms, p95 184 |
| Frame change (idle drift 0) | before→after 42.2 %, started→after 50.6 % | before→after 95.2 %, started→after 2.1 % |
| Teardown | Disconnect → phone "Disconnected", cloudflared gone, link **530** | player window closed → "The game window closed.", cloudflared gone, link **530** |

At the end of the run: 0 cloudflared processes, no `gc-*` containers, the user-data dir deleted.

Honest limits:

- **Not a physical phone and not a different network.** The phone was a headless browser on this Mac. Its
  packets did cross the public internet to the Cloudflare edge, but the access network was the same. No iOS
  Simulator is installed (`xcrun simctl` is missing).
- "Phone → player latency" is measured on one clock (the phone's `WebSocket.send` → the player's
  `adapter.press`), so it includes the edge hairpin but not the touch-screen and display latency of a real
  phone. A remote phone adds its own distance to Cloudflare.
- On the SNES game, most of the frame change came from START (title → game). After that the change from
  movement was small (2.1 %), so the stronger proof there is the EJS `simulateInput` log.
- `navigator.vibrate`, Wake Lock and PWA install were not exercised on a device. iOS Safari has no
  `navigator.vibrate`, and the code checks for it before use.

## Security notes

- Nothing listens and no tunnel exists before a click in Kitty's own UI. The overlay button inside the
  (container-served) player page can only open the dialog.
- Only the pad server is tunnelled: `--url http://127.0.0.1:<pad-port>`, with an empty cloudflared config. The
  player, ROM, saves, Kiri and the item-187 bridge are never reachable. Unknown paths return 404.
- The token is 24 random bytes in the **URL fragment**, so it is never sent to Cloudflare or to the server's
  logs. It is single use, burnt after 8 wrong guesses, and expires after 10 minutes. The phone deletes it from
  its address bar at once. Joining returns a separate 18-byte session id, used only for the WebSocket.
- Every request needs `Host` = the tunnel name, a loopback source address (cloudflared) and, for join and the
  WebSocket, `Origin: https://<tunnel name>` plus the `kitty.pad.v1` subprotocol. The page CSP is
  `default-src 'none'` with only same-origin script, style and wss. Responses send `no-store`,
  `no-referrer`, `nosniff`, `X-Frame-Options: DENY`, COOP/CORP and a minimal Permissions-Policy.
- What a guest can do: press the console's buttons. It cannot save, load, reset, or send arbitrary JSON;
  frames are ≤ 256 B and capped at 120 messages per second. Held buttons are released on disconnect, hidden
  tab, or a forbidden message.
- **The link is public.** Before a phone joins, anyone who sees the QR or the link (screen share, shoulder
  surfing) can take the one slot. The modal says so in a "Public link" badge and a warning, and the user can
  Stop sharing or Disconnect at any time.
- Traffic passes through Cloudflare (TLS terminates at their edge). Quick tunnels are a free testing
  service with no SLA, and Cloudflare can see the button presses.
- Injection uses `executeJavaScript` with a script built only from one of 12 constant button names.

## What the owner must decide

1. **Ship the tunnel as the default?** The prototype makes it the default (with the "Public link" warning) when
   cloudflared is installed, with `KITTY_PHONE_TUNNEL=0` as the kill switch. The alternative is opt-in per
   click, LAN first.
2. **Bundle cloudflared or require it?** The prototype uses an installed binary (Homebrew path, PATH, or
   `KITTY_CLOUDFLARED`). Bundling adds about 40 MB per architecture and brings Cloudflare's licence and update
   duties.
3. **Accept Cloudflare in the path** (they can see button presses; free tier, no SLA). The alternative is
   Kiri share, once the router allows it and the owner signs in.
4. **Retire the item-187 LAN bridge?** The new pad server covers LAN for every engine. Keeping both is
   redundant; it was left untouched to keep this change reviewable.
5. **Real-device check:** one test with a physical phone on mobile data, which I could not do.
6. **WebRTC upgrade:** worth it only with a TURN service. Without one, keep WSS.
