# Redesign captures

All frames in this directory were written by the real Electron app through
`desktop/scripts/capture.cjs`, which boots `scripts/qa-launch.cjs`: the real renderer, preload and
IPC handlers, with `up`/`stop`/`down` guarded so no container is created, started or stopped.
Registry data, Kiri status, project paths, ports and logs are real values from this workspace.

## Final set — `v4-*`

`capture-v4-steps.cjs` is the step module. Every frame is asserted against the visible view's
`h1` and the active rail item before capture, so a stale hidden panel cannot be mistaken for the
new route. A harness-only style suppresses the app's 180ms view transition; app CSS is unchanged.
Captured at 1440×900 on 2026-11-28.

| Frame | View / state |
| --- | --- |
| `v4-01-project.png` | Project — template cards with real numbers as covers |
| `v4-02-registry.png` | Registry — storefront stats, chips and product cards |
| `v4-03-preview.png` | Registry preview — real manifest in the terminal field |
| `v4-04-registry-again.png` | Registry return after preview |
| `v4-05-wizard-source.png` | Create-sandbox wizard, step 1 / 5 |
| `v4-06-sandboxes.png` | Sandboxes — live Kiri state, stat tiles and detail panel |
| `v4-07-settings.png` | Settings — Appearance group |
| `v4-08-consoles.png` | My Consoles |
| `v4-09-games.png` | My Games |
| `v4-10-controllers.png` | My Controllers — object on the studio stage |
| `v4-11-registry-dark.png` | Explicit dark grade, same registry |
| `v4-12-registry-light.png` | Explicit light grade, same registry |

Reproduce from `desktop/`:

```sh
npx electron scripts/capture.cjs docs/screenshots/redesign docs/screenshots/redesign/capture-v4-steps.cjs
```

## Historical sets

- `01-*` … `10-*` — first (editorial/cream) pass. Several frames are mislabelled or were captured
  mid-transition; kept only as provenance, not proof.
- `v2-*` — editorial/cream direction with content assertions and rail/layout fixes.
- `v3-*` — first gaming palette pass; same composition as v2 with new colours only. Superseded
  after the owner said the change had to be structural.
- `capture-steps.cjs`, `capture-library-steps.cjs`, `capture-v2-steps.cjs`, `capture-v3-steps.cjs`
  — step modules for those historical sets.
