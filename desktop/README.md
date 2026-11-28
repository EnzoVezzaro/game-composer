# Game Composer Desktop Shell

This is an isolated Electron shell for a future desktop workflow around `gamecomposer.yml`. The desktop surface is deliberately independent of runtime, CLI, core, SDK, docs, and E2E packages.

## Run

Install the package dependency, then start Electron from this directory:

```sh
npm install
npm start
```

`npm run check` performs Node syntax checks on the shell entry points. It does not install dependencies or validate the eventual SDK integration.

## Adapter boundary

`src/contract-adapter.cjs` exports `createContractAdapter(contractObject, lifecycleRunner)`. Its adapter exposes `describeContract()` and `runLifecycle()` and passes injected values through without inspecting contract fields or naming lifecycle steps. The preload currently injects neither value, so the UI marks the contract **UNVERIFIED** and lifecycle execution remains unavailable.

The SDK/schema owners must confirm the contract representation, lifecycle invocation and result shape, error handling, and how the desktop host supplies the injected object and runner before this seam is connected.

See [`docs/assumptions.md`](docs/assumptions.md) for the assumptions requiring confirmation and [`docs/review-note.md`](docs/review-note.md) for observed versus placeholder behavior.
