# Verdict — controlled `DOCKER_BUILDKIT=0` Kiri builder diagnostic

- run_id (UTC): `20261128T052614Z`
- verdict: **INCONCLUSIVE**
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

The complete, unedited combined stdout/stderr capture is in
`kiri-build-dockerbuildkit0.20261128T052614Z.txt`, including the UTC header,
the exact command, the hard-timeout settings, the full log body, and the
exit/duration footer.

## Why the verdict is INCONCLUSIVE

1. The variable was applied: Kiri/Docker emitted `DEPRECATED: The legacy
   builder is deprecated ... BuildKit is currently disabled; enable it by
   removing the DOCKER_BUILDKIT=0 environment-variable`. That confirms the
   env var reached this one build and the legacy builder was selected, not
   BuildKit.
2. After that one notice, the build emitted no further output, no error, and
   no layer/fetch progress for the whole 180 s window; it produced no image
   and had to be killed by the watchdog.
3. A silent hang with no diagnostic output does not identify the failing
   layer. It is equally consistent with a stalled legacy builder, a stalled
   Kiri/Docker daemon path shared by both builders, or a pre-first-log network
   or daemon stall. This single run cannot distinguish those possibilities,
   so **no root cause is assigned**.
4. Specifically, this run does **not** establish that BuildKit is the blocker:
   BuildKit was disabled for this command, and the hang still occurred. It
   also does not establish the converse. Any claim about which component is
   at fault would need additional committed evidence.

## What would be required to close this

Additional, separately committed evidence with bounded timeouts — for example
daemon/builder logs or builder inspection — would be needed to localize the
fault. Those probes were out of scope here (no Kiri restart, no container
action), so none were performed.

## Boundary

This is builder-diagnostic evidence only. It makes no playability claim and
does not exercise the CLI lifecycle, HTTP routes, input, or rendered frames.
