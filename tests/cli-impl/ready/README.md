# IMPL-2: player readiness gate tests

Mock-only tests for `gamecomposer.runtime._wait_for_player`.

Every test replaces the module clock, the sleep function and the HTTP opener
with in-process mocks. No Kiri command, container, restart or real network
connection is made; the tests exercise the readiness wait in isolation.

Run from the repository root:

```
python3 -m pytest tests/cli-impl/ready -q
```
