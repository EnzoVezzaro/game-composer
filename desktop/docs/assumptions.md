# Desktop integration boundaries

- The desktop host imports the built SDK entry point from `sdk/dist/index.js`; run the SDK build before starting Electron.
- Project selection accepts a YAML file path. The desktop calls `gamecomposer.api.execute(..., "config")` for host-side validation and normalization, then uses the SDK `parseConfig` export on the returned JSON before displaying it.
- `GameComposerClient` requires a `LifecycleTransport`. Desktop implements it by invoking `gamecomposer.api.execute` with the SDK's `up`, `down`, or `status` operation and the selected config path.
- Lifecycle result values are intentionally generic in the SDK. This adapter returns Python API output as text and converts a nonzero Python exit into an error using stderr/stdout.
- The SDK exposes an optional `AbortSignal`; the current UI does not provide a cancellation control.
- Runtime availability and behavior remain the responsibility of the Python API/runtime. The desktop shell does not claim that Kiri is installed or that a selected project can run successfully.
