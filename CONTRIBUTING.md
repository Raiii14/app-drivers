# Contributing to app-drivers

Contributions are welcome, especially new desktop app drivers and macOS/Linux verification of existing ones.

## Workflow

1. Fork this repository and create a short-lived branch from `main`.
2. Install dependencies with `bun install`.
3. Make your change and add deterministic unit tests using `FakeRunner` in `test/`.
4. Verify locally with `bun run typecheck` and `bun test`.
5. Open a Pull Request describing what you tested (unit tests vs. live OS run) and any app version or OS caveats.

## Adding a new desktop app driver

1. Create `src/apps/<app-name>/index.ts` on top of `DesktopSession` (`src/core/session.ts`).
2. Add any OS-specific app names, shortcuts, or default paths to `PlatformAdapter` (`src/core/platform.ts`).
3. Add a thin CLI entrypoint in `src/bin/<app-name>.ts` that emits a single `Result<T>` JSON object on stdout and wire it into `package.json` (`bin` and `scripts`).
4. Add `FakeRunner` regression tests in `test/` covering failure modes (focus loss, missing window, unexpected dialog, or guard failure).
5. Update the **Status** table in `README.md` honestly (`Unit-tested`, `Verified live`, or `Untested`).

## Safety rules

- Keep passwords, tokens, connection strings, and private desktop screenshots out of commits and test fixtures.
- Fail closed on unexpected dialogs (including password prompts) instead of typing or reading credentials.
- Record live hardware verification explicitly (OS version, app version, and what passed or failed).
