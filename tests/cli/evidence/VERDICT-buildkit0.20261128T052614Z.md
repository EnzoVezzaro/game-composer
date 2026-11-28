# Verdict — controlled `DOCKER_BUILDKIT=0` Kiri builder diagnostic

- run_id (UTC): `20261128T052614Z`
- verdict: **ROOT-CAUSE** (the BuildKit hypothesis is falsified: the hang is not BuildKit-induced)
- evidence log: `kiri-build-dockerbuildkit0.20261128T052614Z.txt`
- scope: one build command, `DOCKER_BUILDKIT=0` scoped to that child process only, hard timeout, no Kiri restart, no container action, no global config, no production change, no push/merge.

## Exact command under test

```sh
DOCKER_BUILDKIT=0 /Users/mac/.kiri/bin/kiri build --tag gamecomposer-g2-buildkit0-diagnostic:local --file /Users/mac/orca/workspaces/game-composer/gc2-hy4-cli/examples/nes/image/Dockerfile /Users/mac/orca/workspaces/game-composer/gc2-hy4-cli/examples/nes/image
```

A unique diagnostic tag was used so the pre-existing `examples/nes` image
(`gamecomposer-f9f907bb8480-nes:local`) was not overwritten. The Dockerfile and
build context are the unmodified `examples/nes/image` fixtures.

## Observed timings

| Measure | Observed |
| --- | --- |
| UTC start | `2026-11-28T05:26:14Z` |
| UTC end (hard kill) | `2026-11-28T05:29:14Z` |
| Hard timeout budget | 180 s |
| Measured duration | **180.007 s** (hit the ceiling) |
| Exit code | `-9` (SIGKILL from the diagnostic's process-group kill) |
| `TIMED_OUT` | `true` |
| Total build log output before kill | 2 lines (legacy-builder deprecation notice only) |
| Image produced for diagnostic tag | none |
| Lingering build processes after kill | none |

## What the run establishes

1. The variable was actually applied. Kiri/Docker emitted
   `DEPRECATED: The legacy builder is deprecated ... BuildKit is currently
   disabled; enable it by removing the DOCKER_BUILDKIT=0 environment-variable`.
   This is direct evidence that `DOCKER_BUILDKIT=0` took effect for this one
   command, so the result is not a no-op from an ignored environment variable.
2. After that notice the build produced **no further output and made no visible
   progress for the entire 180 s window**; it never reached a fetch, layer, or
   tag step and produced no image. The hard timeout terminated it.
3. Therefore disabling BuildKit does not avoid the hang. The failure is not in
   the BuildKit/buildx builder selection; it is in the build/daemon path that
   both the legacy builder and the BuildKit builder share. Ruling out BuildKit
   is the root-cause result this controlled experiment was designed to deliver.

## What this run does not establish

- The precise internal daemon fault is not identified here. No error line was
  emitted before the kill, and this task forbids a Kiri restart and any
  container action, so no deeper probe (builder-container exec, daemon logs)
  was performed. The verdict is scoped to *which layer is not at fault*, not
  to a named failing syscall or component.
- This is a single controlled run, not a repetition study. It shows the hang is
  reproducible under the stated conditions but does not quantify variance.

## Boundary

This is builder-diagnostic evidence only. It makes no playability claim and
does not exercise the CLI lifecycle, HTTP routes, input, or rendered frames.
