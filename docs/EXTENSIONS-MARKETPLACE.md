# Game Composer Extensions (RFC)

## Goals
A generic local-first extension system and optional open marketplace. Core gameplay works offline without marketplace, account or central server. Install from Git URLs, local packages or optional community registries; pin versions and commit hashes, verify integrity, review permissions and approve updates. Publish an open manifest schema and SDK. No integration provider is required.

## Extension API
Versioned YAML manifest declares ID, version, entrypoint, API compatibility, hooks and requested capabilities. Hooks include game.started/stopped, sandbox.started/stopped, snapshot.created, challenge.created/completed, multiplayer.invite.created and clip.created. Events carry minimal typed metadata; secrets and game state are excluded by default. Document commands, UI contributions, lifecycle (install, enable, disable, update, uninstall), asynchronous dispatch, timeouts, bounded queues, retries/idempotency and failure isolation. Plugins must not block gameplay. Multiplayer and Git hooks depend on those features being implemented.

## Security and autonomy
Run third-party code in a separate restricted process or sandbox with enforceable filesystem/network permissions; deny by default, no raw Kiri control or host shell. If isolation cannot be enforced, do not enable untrusted code. Store credentials in OS keychain, scope access, redact logs, support revoke/uninstall. No silent installation, outbound posting or credential sharing. Registry is discovery only; support multiple registries and local cache. Document publishing, review, provenance and compatibility.

## Scope boundary
Discord is a separate optional plugin and follow-up PR, not part of this RFC's implementation or acceptance criteria. Preserve generic event and capability interfaces without provider-specific dependencies. The follow-up can explore official Discord authorization, presence, sharing and supported streaming workflows independently.

## Milestones and acceptance
1. Manifest schema, SDK, hook dispatcher, lifecycle and permission model; test versioning, isolation, failure and revocation.
2. Local/Git installer, pinned updates, uninstall and optional registry UI; demonstrate offline core and local extension use.
3. Publish extension author guide and a provider-neutral sample plugin; verify third-party install without central registry, hook delivery, lifecycle and permission enforcement.
4. Demonstrate that the entire system works without Discord or any external integration.

This RFC is a design and implementation checklist, not working code.
