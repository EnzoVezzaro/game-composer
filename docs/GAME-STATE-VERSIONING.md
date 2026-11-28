# Game State Versioning — Git for video games (RFC)

## Goal
Give players a local version history of their gameplay: capture a checkpoint, restore it, fork alternate timelines, switch branches, and share portable checkpoints where compatible. Preserve original progress. No ROM modifications required.

## UX
Desktop timeline/tree with named checkpoints, timestamps, optional thumbnails, notes and parent links. Actions: Save Snapshot, Restore, Fork Timeline, Switch Branch, Rename, Export/Import and Delete. Fork from any checkpoint; subsequent saves advance only the selected branch. Restoring an old checkpoint must not overwrite newer progress; offer a new branch or detached state. Prompt to checkpoint dirty state before switching. No arbitrary merge of divergent emulator memory; defer game-specific merge support.

## Architecture
A standard Git repository per game is the authoritative version graph and content-addressed object store; no proprietary parallel history database. Kiri owns sandbox lifecycle, not necessarily emulator memory: current browser-based emulators execute in the browser, so filesystem/container snapshots alone cannot capture gameplay. Define an emulator adapter with capabilities, pause/resume, serialize/deserialize state and flush persistent saves. Implement jsnes first, then verify EmulatorJS SNES state support. Unsupported adapters expose save-file-only checkpoints clearly, never claim exact resume. Capture emulator state and persistent saves at a consistent boundary; resume after capture. Record game/emulator hashes, versions, platform, manifest digest, state format, parent ID, branch and blob hashes. Use atomic writes and transactional ref updates, per-session locking and crash recovery. Restore only into a compatible paused or fresh session, with rollback on failure. Avoid cloning a live sandbox's ports or credentials; allocate fresh runtime identity for concurrent forks.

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
Scope commands to a selected manifest/service. SDK and Electron use the same versioning API. Use native Git refs, commits, blobs, packing and garbage collection; enforce quotas and explicit retention policies. Optional autosave before risky operations; never silently delete named checkpoints.

## Portability and security
Export metadata and state/save blobs, not ROMs, BIOS, credentials or unrelated host files. Require matching game and emulator hashes or an explicitly supported migration; verify hashes, archive size and paths, reject traversal and malformed input, stage imports before committing. Warn that save data may be private. Imported states are untrusted; deserialize inside isolated compatible runtime where feasible. No cloud sync or public sharing required for MVP.

## Implementation milestones
- [ ] Define adapter contract, metadata schema, native Git repository layout, atomic writes and compatibility rules.
- [ ] Implement NES jsnes capture/restore and persistent-save consistency; verify actual game state, not just files.
- [ ] Implement snapshot history, branch/fork/switch and rollback; CLI and SDK.
- [ ] Build desktop timeline and branch picker, checkpoint thumbnails and dirty-state prompts.
- [ ] Add portable export/import, integrity checks, quotas and safe garbage collection.
- [ ] Add SNES adapter after verifying serialization; document unsupported games and formats.

## Acceptance
Use licensed homebrew NES and SNES examples with real Kiri-backed desktop sessions. Capture checkpoint A, advance to B, fork from A, advance to C, then independently restore B and C and verify game state and saves. Restart app/runtime and verify both branches persist. Test incompatible versions, corrupt blobs, interrupted writes, concurrent access, failed restore rollback, import traversal/size limits, and solo gameplay regressions. Test portability on a second compatible machine. Record actual E2E evidence and latency/storage overhead before marking supported. No runtime functionality is delivered by this RFC.

## Native Git interoperability (mandatory)
Use actual Git repositories with ordinary branches, tags, commits and working trees. Game Composer is an optional orchestration/UI layer, not a required Git server or custom client. Standard Git CLI, GitHub Desktop, Sourcetree, IDEs and self-hosted Git servers must be able to clone, inspect, branch, checkout, fetch, push and tag without a Game Composer plugin. Git is the source of truth. Store versioned manifest, compatibility metadata, emulator state and saves in documented relative paths; use binary attributes for state files, no automatic binary merge. Default to ordinary Git blobs for small states; optional Git LFS for large states with explicit client requirements, never mandatory for the MVP. No mandatory account, cloud, daemon, or hosted service; local repositories work offline, optional user-selected remotes. Use installed Git through safe argument vectors; do not execute repository hooks or external filters from untrusted imports. External checkout changes must be detected and validated before explicit restore; never deserialize or launch automatically on checkout. Use native Git locking and compare-and-swap ref updates; avoid destructive reset, force push or automatic conflict resolution. Keep ROMs, BIOS, secrets and runtime caches outside tracked paths. Document that Git clients manage history and files, while a compatible emulator/Game Composer adapter is needed to resume gameplay. Test round-trip clone, branch, tag, checkout, push and fetch using stock Git and at least one independent GUI client, offline use, and recovery from externally changed refs. No custom server required.

## Game Challenges (Git-native extension)
Players can publish a challenge from any compatible checkpoint: e.g. defeat a boss, finish a level, or beat a time. Create an ordinary Git tag pointing to a commit containing the checkpoint and a versioned challenge descriptor (title, instructions, starting checkpoint reference, compatibility hashes, objective, optional rules and time limit). Share the repository URL and immutable commit ID or tag; no proprietary challenge server or account required. Local/offline challenges work identically. Participants clone or fetch using any standard Git client, verify the starting commit, and create their own attempt branch without altering the original checkpoint. Game Composer restores the compatible state and records optional results (elapsed time, outcome, final checkpoint and optional replay evidence) as commits on that branch. Participants may share their branch via any Git remote or bundle; do not require merging binary game states. A challenge may be attempted repeatedly on separate branches. Treat self-reported results as unverified; competitive leaderboards and anti-cheat are out of MVP scope. Never distribute ROMs, BIOS or secrets; validate imported state and descriptors, and require explicit restore. Desktop UX: Create Challenge, Copy Link, Open Challenge, Start Attempt, Share Result. Acceptance: two independent clients clone the same tagged NES checkpoint, start separate branches, complete attempts offline, exchange results via stock Git, and verify the original checkpoint remains unchanged. Add SNES after adapter validation. No mandatory centralized service.
