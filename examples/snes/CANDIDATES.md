# SNES homebrew candidates

Candidate checks used EmulatorJS 4.2.3 with its snes9x core and a local browser harness before the selected ROM was published.

| Candidate | License and provenance | Result |
| --- | --- | --- |
| Sure Instinct | MIT; Benny Schulte; source https://github.com/BenjaminSchulte/SureInstinct at `90d70d4bfbf2921b2f8fee0c652523e2365598a7`; ROM SHA-256 `73390b30a441ecc8042038f959b34e981ed8b5a0d9053b4d94d1dcd968a0f0ef`. | Reached stage select after Enter, but its initial screen was black, so it did not meet the continuously visible frame criterion. |
| OpenSNES Neon Breaker (Breakout) | MIT OpenSNES source at `079994ea6903d7bad19f66ed674c4afef8cff277`; generated ROM SHA-256 `ac940bd703e71458cfded9bdde01e15234a7c80ea809a73ab23d87cd9bd8c160`. | Nonblank, but moving-ball animation changed about as many pixels as the idle control; weak input attribution. |
| Kit’s Rooftop Run | MIT OpenSNES source and CC0 game art/audio; release v0.56.0 at `079994ea6903d7bad19f66ed674c4afef8cff277`; ROM SHA-256 `fef8d65fa090e183034632fb336ce9e017e435c4f1fcaf25def9b8808139309f`. | Selected. Nonblank title/game frames, snes9x, audio, and held Right after Start produced a 22.6–22.8% frame change versus 0.12–0.42% idle in two fresh desktop sessions. |

The ROM is locally bundled in template 07 under the permissive MIT source license. See [PROVENANCE.md](PROVENANCE.md) for pinned source, license, ROM digest, and public registry asset URL.
