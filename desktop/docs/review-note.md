# Desktop shell review note

## Observed in this checkout

- The repository currently contains only its root README; no `gamecomposer.yml`, SDK package, runtime, or schema contract is available here.
- The desktop area is a standalone Electron scaffold with context isolation enabled and Node integration disabled in the renderer.
- The adapter exports the requested `describeContract()` and `runLifecycle()` methods and passes injected values through without reading contract properties.

## Placeholder behavior

- The preload injects `undefined` for both the contract object and lifecycle runner. The UI therefore shows **UNVERIFIED**, and calling `runLifecycle()` rejects with a clear unavailable message.
- The contract preview, project connection state, and disabled lifecycle control are presentation placeholders; no YAML parsing, contract validation, SDK calls, or game execution is implemented.
- Adapter parameters and pass-through semantics are scaffolding only. The SDK/schema owners need to confirm the shape and lifecycle behavior before integration.

## Scope boundary

Only files under `desktop/` were added. No root README, runtime, CLI, core, SDK, docs outside this area, or E2E files were edited. No push, merge, or deploy was performed.
