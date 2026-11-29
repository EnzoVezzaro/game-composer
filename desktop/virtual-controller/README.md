# Phone virtual controller

**Default since the tunnel prototype:** the remote phone pad (`pad-*.cjs`, `tunnel.cjs`, `pad/`), driven by
`desktop/src/remote-pad.cjs` and `desktop/src/phone-pad-ipc.cjs`. It works away from the LAN through a
cloudflared quick tunnel, falls back to the LAN, and supports every engine. Design, measurements, security notes
and evidence are in [`docs/VIRTUAL-CONTROLLER-TUNNEL.md`](../../docs/VIRTUAL-CONTROLLER-TUNNEL.md).
The section below describes the original item-187 LAN bridge (`service.cjs`), which stays as the last resort.

# Phone virtual controller (LAN)

The player runs in a Kiri container. This bridge lets a phone on the **same
LAN** press the same controller buttons the keyboard/gamepad already send —
without changing the emulator, exposing Kiri, or using a tunnel.

## Flow

1. Kitty's **Worlds → Phone controller** action (or the `Phone controller`
   button injected into the player page) calls `controller:start` with a
   running sandbox's loopback player URL.
2. `desktop/src/virtual-controller.cjs` spawns `service.cjs` as a plain Node
   process on a free host port, bound to `0.0.0.0:<port>`.
3. The service generates a random invite token, renders a QR of
   `http://<LAN-IP>:<port>/#<token>` with its own byte-mode QR encoder, and
   opens `http://<LAN-IP>:<port>/qr` for the owner to scan.
4. The phone opens `/#<token>`, redeems it once at `POST /join`, then upgrades
   `ws://<LAN-IP>:<port>/stream?session=…` with the existing
   `gamecomposer.v1` subprotocol.
5. Pressing a D-pad/A/B/Start/Select control sends `{t:"down"|"up",b:"…"}` to
   the service, which forwards the same JSON to the container's
   `ws://127.0.0.1:<mapped-port>/stream`. The container remains the only
   authority: it owns the ROM, emulator, frames and save state.
6. Disconnect, tab-hide or page-unload releases every held button.

## Security boundaries

- The upstream endpoint must be an explicit **loopback** player URL with a
  mapped host port. Public/external endpoints are rejected.
- HTTP and WebSocket requests are accepted only from private/LAN source
  addresses with a matching `Host` and `Origin`; no public interface is used
  for the invite, and there is no credentials, tunnel or relay.
- The invite is a 24-byte random token in the URL fragment. It is never
  logged; it is stored only in the QR and a `0600` session file. Failed joins
  are rate-limited and only one guest slot is open at a time.
- Only the eight canonical NES button names cross the bridge — no save/load,
  no file, shell, Kiri or runtime API calls from the phone.
- The player-page hook is a separate file (`templates/02-nes-local-homebrew/
  image/vc-player.js`) hashed into the container's existing strict CSP; the
  only change to `player.html` is one `<script src="/vc-player.js">` tag.
  Keyboard and gamepad input is untouched.

## Verification

- `desktop/test/virtual-controller.test.cjs`: mapping, token/QR/LAN guards and
  a real HTTP/WebSocket round trip into a fake container stream.
- `node tests/virtual-controller/e2e.cjs`: launches a throwaway Kiri sandbox,
  clicks the real Kitty app action, decodes the QR independently with macOS
  Vision, connects a simulated phone on the LAN URL, presses START and proves
  the game frame changed. Evidence and SHA-256s are in
  `tests/virtual-controller/evidence/report.md`.
