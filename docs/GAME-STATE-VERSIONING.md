# Game State Versioning — Git for video games (RFC)

## Goal
Give players a local version history of their gameplay: capture a checkpoint, restore it, fork alternate timelines, switch branches, and share portable checkpoints where compatible. Preserve original progress. No ROM modifications required.

## UX
Desktop timeline/tree with named checkpoints, timestamps, optional thumbnails, notes and parent links. Actions: Save Snapshot, Restore, Fork Timeline, Switch Branch, Rename, Export/Import and Delete. Fork from any checkpoint; subsequent saves advance only the selected branch. Restoring an old checkpoint must not overwrite newer progress; offer a new branch or detached state. Prompt to checkpoint dirty state before switching. No arbitrary merge of divergent emulator memory; defer game-specific merge support.

## Architecture
Game Composer owns a per-game version graph and content-addressed local blob store. Kiri owns sandbox lifecycle, not necessarily emulator memory: current browser-based emulators execute in the browser, so filesystem/container snapshots alone cannot capture gameplay. Define an emulator adapter with capabilities, pause/resume, serialize/deserialize state and flush persistent saves. Implement jsnes first, then verify EmulatorJS SNES state support. Unsupported adapters expose save-file-only checkpoints clearly, never claim exact resume. Capture emulator state and persistent saves at a consistent boundary; resume after capture. Record game/emulator hashes, versions, platform, manifest digest, state format, parent ID, branch and blob hashes. Use atomic writes and transactional ref updates, per-session locking and crash recovery. Restore only into a compatible paused or fresh session, with rollback on failure. Avoid cloning a live sandbox's ports or credentials; allocate fresh runtime identity for concurrent forks.

## Proposed CLI (design, not implemented)
```sh
gamecompose snapshot create --name before-boss
gamecompose snapshot log
gamecompose branch create alternate-ending --from SNAPSHOT_ID
gamecompose branch switch alternate-ending
gamecompose snapshot restore SNAPSHOT_ID
gamecompose snapshot export SNAPSHOT_ID --output checkpoint.gcstate
gamecompose snapshot import checkpoint.gcstate
```
Scope commands to a selected manifest/service. SDK and Electron use the same versioning API. Store refs and metadata separately from immutable blobs; deduplicate identical blobs, compress where useful, enforce quotas and garbage collect only unreachable blobs after explicit retention policy. Optional autosave before risky operations; never silently delete named checkpoints.

## Portability and security
Export metadata and state/save blobs, not ROMs, BIOS, credentials or unrelated host files. Require matching game and emulator hashes or an explicitly supported migration; verify hashes, archive size and paths, reject traversal and malformed input, stage imports before committing. Warn that save data may be private. Imported states are untrusted; deserialize inside isolated compatible runtime where feasible. No cloud sync or public sharing required for MVP.

## Implementation milestones
- [ ] Define adapter contract, metadata schema, graph/ref store, atomic writes and compatibility rules.
- [ ] Implement NES jsnes capture/restore and persistent-save consistency; verify actual game state, not just files.
- [ ] Implement snapshot history, branch/fork/switch and rollback; CLI and SDK.
- [ ] Build desktop timeline and branch picker, checkpoint thumbnails and dirty-state prompts.
- [ ] Add portable export/import, integrity checks, quotas and safe garbage collection.
- [ ] Add SNES adapter after verifying serialization; document unsupported games and formats.

## Acceptance
Use licensed homebrew NES and SNES examples with real Kiri-backed desktop sessions. Capture checkpoint A, advance to B, fork from A, advance to C, then independently restore B and C and verify game state and saves. Restart app/runtime and verify both branches persist. Test incompatible versions, corrupt blobs, interrupted writes, concurrent access, failed restore rollback, import traversal/size limits, and solo gameplay regressions. Test portability on a second compatible machine. Record actual E2E evidence and latency/storage overhead before marking supported. No runtime functionality is delivered by this RFC.
