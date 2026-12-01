# Multiplayer invitations (proposed)

## Goal
Host a local game via Game Composer and invite a second player with a browser link. No guest installation, account, ROM download, or ROM modification. Start with two-player NES and SNES homebrew games.

## Architecture
Kiri owns the Linux sandbox lifecycle; Game Composer owns session and player authorization. Keep one authoritative emulator instance. Existing browser-based players execute emulation in the host browser, not necessarily inside Kiri: first capture the host canvas/audio and inject guest input through an emulator-specific adapter. Later move authoritative rendering into a headless sandbox if needed. Use WebRTC media tracks for video/audio and data channels for controller state. Provide authenticated HTTPS/WSS signaling for offer/answer and ICE exchange; STUN for discovery, optional TURN for restrictive NAT. No public exposure of Kiri APIs or loopback player ports. A remote signaling service is optional for LAN mode but necessary for convenient Internet invitations unless another rendezvous mechanism exists.

## Proposed manifest extension
```yaml
multiplayer:
  enabled: true
  maxPlayers: 2
  mode: shared-instance
  transport: webrtc
  inviteTtlSeconds: 600
```
Place under the service definition; update schema, normalized config and docs together. Default disabled; reject unsupported emulator adapters. Do not put credentials in manifests.

## Implementation work packages
1. Define session manager and emulator adapter: create/revoke invitation, join, assign player slot, apply full controller state, release all buttons on disconnect. Use jsnes controller 2 first; verify EmulatorJS adapter separately. Keep existing solo behavior unchanged.
2. Add host browser capture (canvas.captureStream and Web Audio destination where supported), WebRTC peer connection and guest browser page with keyboard/gamepad controls. Negotiate codec and handle autoplay restrictions. Send sequenced full controller snapshots on unordered low-retransmission channel, periodically refresh state, reject stale/invalid messages, use watchdog for stuck inputs. Reliable channel for session control.
3. Implement signaling and invite redemption: cryptographically random single-use short-lived tokens, HTTPS, host approval, slot limits, origin checks, rate limits, revocation, no tokens in logs, ephemeral TURN credentials. Prefer URL fragment for invite secret and redeem over HTTPS. Host may kick guest; guest cannot access files, shell, runtime API or host controls. Explicitly disclose relay use.
4. Wire SDK and Electron UI: Invite Player, copy link, connection status, player slot, disconnect and revoke. Clean up peers and invitations on game stop; keep saves under host ownership.
5. Add tests and docs: unit tests for token expiry/replay, slot ownership, input validation, disconnect and cleanup; integration tests with two browser contexts; real Kiri desktop E2E with two devices on separate networks, direct ICE and TURN fallback, NES and SNES two-player homebrew. Verify actual player-two input changes game state, audio/video, reconnection, solo regression and no unauthorized access. Record RTT, input-to-display latency, bitrate and packet loss; target under 150 ms input-to-display on a suitable network as a measured goal, not a guarantee.

## Scope boundaries
Not emulator lockstep/netplay, public matchmaking, arbitrary Internet exposure, commercial ROM distribution or multi-host scheduling. Host must remain online. Browser capture and audio compatibility need validation. LAN proof first, Internet invite second, SNES third. Do not advertise multiplayer as working until acceptance evidence is recorded.
