# End-to-end acceptance and evidence

The release claim is tied to a recorded run on a named host, runtime version, image digest, homebrew game, and controller. Store the manifest, asset checksum and provenance, command results, and observations together. Record graphics, audio, controls, and saves separately so a partial pass stays visible. `tests/e2e-strategy/STRATEGY.md` and `REPORT_TEMPLATE.md` define the pass bar: **PASS — playable path evidenced** requires real launch, input, before/after display captures, a fresh-session repeat, and reproducible artifacts. Source inspection, a successful build, a running container, or an HTTP 200 is a prerequisite, not playability evidence.

## Current evidence status

| Claim | Evidence in this checkout | Status |
| --- | --- | --- |
| CLI exists and validates all shipped manifests | `pyproject.toml` declares `gamecompose` / `game-compose`; `gamecompose --help` and `config` on `gamecomposer.yml`, `examples/nes/gamecomposer.yml`, `examples/snes/gamecomposer.yml` succeeded locally during closeout (Python 3.10+, PyYAML + jsonschema). | Implemented and locally checked (resolves R5) |
| Strict v0.2 schema, path containment, dependency order/cycle checks | `specs/game-compose.schema.json` (`additionalProperties: false`), `gamecomposer/core.py` (`_resolve_project_path`, `order`). | Implemented and locally checked via `config` |
| Kiri is available on this host | Read-only `kiri version` / `kiri ps`; `docs/PLATFORM-MATRIX.md` local evidence. | Locally evidenced for Kiri, **not** for playability |
| Image build, SHA-256 verified download/cache, mounts, loopback publish, lifecycle | `gamecomposer/runtime.py`; `kiri ps` showed launched `gamecomposer-<id>-*:local` images and `gc-<id>-*` containers with `127.0.0.1` port mappings. | Implemented; launch orchestration observed, not a playability pass |
| Playability of NES / SNES examples (frames, audio, input) | No completed `REPORT_TEMPLATE.md` exists. | **UNKNOWN — not claimed** (R1 stays open) |
| Docker dependency | None for the operator: Kiri is Docker-API-compatible and the adapter drives Kiri's CLI; no Docker CLI/daemon/Compose file is required. | Contract clarified across owned docs (resolves R2) |

A passing `config` or `ps` must never be quoted as a game-session pass. The Docker wording above is the consistent phrasing used in `README.md`, `docs/user-guide.md`, `docs/architecture.md`, and `docs/roadmap.md`.

## Local play

Run these from one host with the chosen runtime and a redistributable homebrew fixture (the repo ships JSNES + *8-Bit Table Tennis* and EmulatorJS 4.2.3 + *Pocket Bugs*). Record exact versions and digests.

1. Start on a clean supported host with Kiri and the chosen runtime. Run `gamecompose --file <manifest> config` and inspect the normalized output; confirm it starts no processes. *(Executable today.)*
2. Run `up` for one service. Confirm `ps` reports it and `logs` identifies its output. Verify rendered frames, audible game audio, and gameplay input from the selected controller. *(Commands are implemented; the graphics/audio/input observations require a recorded E2E pass and are not yet evidenced.)*
3. Create an in-game save, run `stop`, start again, and load the save. Run `up` a second time and confirm there is still one running instance. *(Idempotent `up`, unchanged-config no-op, preserved save/writable mounts, and reverse-order `stop` are implemented in `runtime.py`; the in-game save/load observation is not yet recorded.)*
4. Run `down`. Verify the service's owned Kiri objects are removed and the save still loads after a fresh `up`. *(Container removal with preserved `saves`/`writable` directories is implemented; the reload observation needs E2E evidence.)*
5. Repeat with two services, a declared `depends_on`, and distinct saves and output assignments. Observe dependency startup and reverse shutdown order. Attempt to stop only a live prerequisite and confirm the request fails without changing state. *(Topological ordering, transitive selection, and the active-dependent guard are implemented; no two-service example is shipped, so this remains an acceptance task.)*
6. Run negative cases for a cyclic dependency, missing local asset, checksum mismatch, unsupported OS/device/output capability, and a failed prerequisite. Record which services start and which errors appear. *(Cycle, path, checksum, and capability errors are implemented; confirm each with a recorded run.)*

## Desktop and web

The Tk client `gamecomposer/desktop.py` calls the same `gamecomposer.api.execute` as the CLI; it is implemented but has no recorded E2E run. Preview and launch from one surface, observe live state and logs from the other, then stop, and record whether opening a project leaves it stopped. The Electron shell in `desktop/` is a separate prototype showing an explicit **UNVERIFIED** state with lifecycle actions disabled; it is not yet wired to the Python runtime. The TypeScript `sdk/` scaffold supplies types and unit tests but no integrated host service.

A browser control surface (authenticated local host API, project authorization, origin checks) is **not implemented**; when it is, verify that an unauthorized browser session cannot start, stop, or read logs.

For browser play, the shipped `browser-local` examples serve the player from a loopback Kiri-published port; the SNES page also fetches its core from `cdn.emulatorjs.org`. Run the game on the host and play from a separate device where applicable, then record browser, network, resolution, frame rate, and latency measurement method. Verify video, audible audio, controller response, reconnect behavior, and input release on disconnect. Publish measured median and tail latency against a target agreed for that host and network. An HTTPS tunnel or a dashboard that only forwards a web port is control-plane evidence only; native remote/browser streaming is not implemented and must not be claimed.
