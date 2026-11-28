# Kit’s Rooftop Run playability evidence

**Verdict: PASS in two fresh desktop sessions.** The app opened the example, each session created a fresh Kiri container, EmulatorJS 4.2.3 loaded the snes9x core and ROM, and the frame counter advanced. Both idle frames were recognizable and nonblank. After the mapped Start key and a held Right key, the character moved across the rooftop and the captured frame changed far more than during idle.

| Session | Idle changed pixels | Input changed pixels | Input share | Result |
| --- | ---: | ---: | ---: | --- |
| 1 | 2,057 / 1,728,000 | 389,340 / 1,728,000 | 22.56% | PASS |
| 2 | 7,308 / 1,728,000 | 393,330 / 1,728,000 | 22.79% | PASS |

The input map recorded in both reports is Start=Enter and D-pad Right=ArrowRight. Both reports show a loaded snes9x core, a fetched `/rom`, a progressing frame counter, `freshStart: true`, and `containerAbsentAfter: true`. Full frame captures and session metadata are under `tests/e2e-desktop/artifacts/snes-rooftop-run/`.

This confirms the selected ROM has visible input-correlated gameplay under the tested desktop path. Physical gamepad delivery and audio output were not separately measured. See [PROVENANCE.md](PROVENANCE.md) and [CANDIDATES.md](CANDIDATES.md).
