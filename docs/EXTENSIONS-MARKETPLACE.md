# Game Composer Extensions (RFC)

## Goals
An optional, local-first extension system and open marketplace. Core gameplay must work offline without marketplace, account or central server. Install extensions from Git URLs, local packages or optional community registries; pin versions and commit hashes, verify integrity, review permissions and explicitly approve updates. Publish an open manifest schema and SDK.

## Extension API
Versioned YAML manifest declares ID, version, entrypoint, API compatibility, hooks and requested capabilities. Hooks include game.started/stopped, sandbox.started/stopped, snapshot.created, challenge.created/completed, multiplayer.invite.created and clip.created. Events carry minimal typed metadata; secrets and game state are excluded by default. Optional commands and UI contributions use documented interfaces. Dispatch asynchronously with timeouts, bounded queues, retries/idempotency and failure isolation; plugins must not block gameplay. Multiplayer and Git hooks depend on those features being implemented.

## Security and autonomy
Run third-party code in a separate restricted process or sandbox with enforceable filesystem/network permissions; deny by default, no raw Kiri control or host shell. If isolation cannot be enforced, do not enable untrusted code. Store credentials in OS keychain, scope access, redact logs, support revoke/uninstall. No silent installation, outbound posting or credential sharing. Registry is discovery only; support multiple registries and local cache. Document publishing, review, provenance and compatibility.

## Discord reference extension
Use official supported Discord APIs and SDKs. Optional account linking via OAuth2 with least privilege; use bot/webhook authorization for channel posts where appropriate, never user tokens or self-bots. Explore Rich Presence via supported SDK, share multiplayer invitations, Git challenges and clips through explicit user-approved channels/actions, and configurable event-to-action rules. For live streaming, investigate supported Discord capabilities; MVP can open a user-controlled sharing workflow or share a Game Composer stream link. Do not promise automated Go Live or unsupported screen-sharing APIs. Keep Discord optional and independent of core.

## Milestones and acceptance
1. Manifest schema, SDK, hook dispatcher and permission model; test versioning, isolation, failure and revocation.
2. Local/Git installer, pinned updates, uninstall and optional registry UI; demonstrate offline core and local extension use.
3. Discord reference plugin with supported authorization, presence and channel sharing; test consent, revoked tokens, network failures and no secret leakage.
4. Investigate live streaming feasibility and document supported workflows; test on real Discord account with explicit authorization.
5. Publish extension author guide and sample plugin; verify third-party install without central registry.

This RFC is a design and implementation checklist, not working code.
