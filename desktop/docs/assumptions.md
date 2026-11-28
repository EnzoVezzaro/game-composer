# Assumptions requiring confirmation

The following are implementation assumptions for this isolated scaffold, not claims about the Game Composer schema or SDK:

1. **Desktop packaging:** Electron is an acceptable desktop host for this surface. Confirm the product's desktop framework and supported operating systems.
2. **Contract injection:** The host can provide a contract object to the adapter. Confirm whether the SDK exports an in-memory object, parsed YAML, a file handle, or another representation.
3. **Description:** `describeContract()` can return the injected value unchanged for a later UI consumer. Confirm the SDK's supported description API and safe display representation.
4. **Lifecycle delegation:** The host can supply a function that accepts the contract object and optional caller arguments. Confirm the SDK's actual lifecycle API, required inputs, output, cancellation, progress, and error semantics.
5. **Project selection:** The initial shell shows a single unconnected project surface. Confirm whether users need project discovery, file selection, or multiple open projects.
6. **YAML display:** `gamecomposer.yml` is the expected user-facing project filename based on the task request; no YAML keys, nesting, or validation rules are assumed here.

Until those points are confirmed by the schema and SDK owners, the contract is labelled **UNVERIFIED** and the lifecycle action remains unavailable.
