# Kitty studio adaptation screenshots

Captured December 1, 2026 from the real Electron app with the guarded QA launcher, isolated temporary app and library data directories, and the current registry catalog. The harness blocks container start, stop, and removal operations; the screenshots show a draft only, and no sandbox was created.

| Screenshot | View |
| --- | --- |
| `create-select-desktop.png` | Select stage at 1440 × 1000, with the NES URL homebrew template and its manifest preview |
| `create-select-narrow.png` | Select stage at 390 × 844 |
| `create-review-desktop.png` | Validated Review & Launch at 1440 × 1000 |
| `create-review-narrow.png` | Validated Review & Launch at 390 × 844 |
| `settings-desktop.png` | Existing grouped Settings navigation at 1440 × 1000 |
| `settings-narrow.png` | Grouped Settings navigation at 390 × 844 |

The narrow captures use the harness's temporary 320 px window minimum to inspect responsive behavior below Kitty's normal desktop minimum width. The QA process read the live Kiri listing and attempted to restore remembered projects; several remembered manifest paths were stale, and their restore requests failed without changing those projects.
