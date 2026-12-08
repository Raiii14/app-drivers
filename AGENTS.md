# AGENTS.md

Conventions for agents modifying this repository. When adding a new desktop app driver, read [`CONTRIBUTING.md`](CONTRIBUTING.md) first.

## Architectural invariants

- Warn the user to keep hands off the mouse and keyboard before running any `--headed` command, and wait if a password or login dialog appears instead of typing credentials.
- Route every `agent-desktop` subprocess call through `DesktopSession` (`src/core/session.ts`) and `RunnerAdapter` (`src/core/runner.ts`) so unit tests run offline via `FakeRunner`.
- Keep OS-specific app names, log paths, and shortcuts inside `PlatformAdapter` (`src/core/platform.ts`).
- Emit exactly one JSON `Result<T>` object (`{ ok: true, data }` or `{ ok: false, error }`) on stdout from every CLI entrypoint under `src/bin/`, and exit `0` on `ok: true` or `1` on `ok: false`.
- Guard every destructive or headed GUI action with explicit preconditions (window focus, active tab or target count) before sending input, and verify postconditions after.
- Use standard `node:*` APIs and `node:test` + `node:assert/strict` so tests run on both Bun and Node 24+.
- Replay every fixed bug or UIA quirk as a deterministic `FakeRunner` test in `test/`.

## Completion gate

A change is complete when `bun run typecheck` and `bun test` both exit `0`, and `README.md` **Status** accurately reflects what was unit-tested vs. verified live on hardware.
