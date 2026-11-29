# Phone controller — end-to-end evidence

- Result: **passed**
- Started: 2026-11-29T01:38:44.009Z · Finished: 2026-11-29T01:39:00.525Z
- Sandbox: instance 2 at http://127.0.0.1:52077/
- LAN bridge: 192.168.1.117:52105 -> http://127.0.0.1:52077/
- QR decode (macOS Vision): `VALUE=http://192.168.1.117:52105/#4i_8LOyVE3CHooLCRVUsiibMII2JHK2V`
- Frame SHA-256 before: `dff2f8b843c45f1e85623a39340a29a6294c392e26ecf46cd854e59f6782ce9a`
- Frame SHA-256 after START: `092713b8090801e1b9afb124b36482d5070ca154276dc9ded21b88af616abef8`
- Changed pixels: 17.2%
- Authoritative input events: 0 -> 2

## Steps
- 2026-11-29T01:38:45.387Z — throwaway Kiri sandbox instance 2 at http://127.0.0.1:52077/
- 2026-11-29T01:38:48.560Z — Kitty window attached over CDP
- 2026-11-29T01:38:51.683Z — opened the local-homebrew template in the real app
- 2026-11-29T01:38:53.124Z — clicked the real app Phone controller action
- 2026-11-29T01:38:53.165Z — LAN bridge 192.168.1.117:52105 forwarding to http://127.0.0.1:52077/
- 2026-11-29T01:38:58.307Z — QR code independently decoded by macOS Vision to the LAN invite URL
- 2026-11-29T01:38:58.771Z — simulated phone on http://192.168.1.117:52105 connected: Connected · press any button
- 2026-11-29T01:38:59.716Z — frame changed: dff2f8b843c45f1e -> 092713b8090801e1 (17.2% pixels), emulator inputEvents 0 -> 2
- 2026-11-29T01:38:59.777Z — container gc-92466c712658_2-nes logged 2 input edges
- 2026-11-29T01:39:00.525Z — removed throwaway sandbox instance 2

## Evidence files (SHA-256)

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `tests/virtual-controller/evidence/app-phone-action.png` | 437574 | `c27a90db92ccc78b491e18bacb6b50d8d012fa8ef58ad3c6fc1884818ac42b81` |
| `tests/virtual-controller/evidence/player-before.png` | 7141 | `dff2f8b843c45f1e85623a39340a29a6294c392e26ecf46cd854e59f6782ce9a` |
| `tests/virtual-controller/evidence/player-baseline.png` | 7141 | `dff2f8b843c45f1e85623a39340a29a6294c392e26ecf46cd854e59f6782ce9a` |
| `tests/virtual-controller/evidence/qr-page.png` | 28513 | `249aae2b0fd35d617e529f2eae09aa6c60ad7551ce76a760aa3aa1c339ce628f` |
| `tests/virtual-controller/evidence/qr.svg` | 7639 | `1457fb8695b7f33d4f6196ae43c6de0ccb431b42728c0a7ed328b6cd6ad97a90` |
| `tests/virtual-controller/evidence/qr-module.png` | 1436 | `1cb8c8b9332c29243b83ff51e0c43ecaaa7da666693ad2bdf87f2922a7d1de4b` |
| `tests/virtual-controller/evidence/qr-decoded.txt` | 67 | `9a6c77be374e8f2154183382fa349fa524f1b007408ee823d73bcd3cf62faba7` |
| `tests/virtual-controller/evidence/controller-page.png` | 22658 | `c9cd288eba7f2fbb895648350bb6a5479e980ba58376f61831a617d1ebea5533` |
| `tests/virtual-controller/evidence/player-after.png` | 6825 | `092713b8090801e1b9afb124b36482d5070ca154276dc9ded21b88af616abef8` |
| `tests/virtual-controller/evidence/frame-analysis.json` | 156 | `bc08c5b08b3082861a2ad4c6ca5f2d96a64f2d3e3d2f45fe53f61498d1d9ecb0` |
| `tests/virtual-controller/evidence/kiri-emulator-input.log` | 82 | `1ed5bacfee26f74d4b2cc58ceb5497ec0eedfd49af097bf3781c78c35de0edfe` |
| `tests/virtual-controller/evidence/report.json` | 6222 | `7f72cdada45096c1444bc30a49b6b6623fffb7e6ce2265ee558e1e302474b6dd` |

