# Contributing to app-drivers

Contributions are welcome, especially new desktop app drivers and macOS/Linux verification of existing ones.

## Reporting problems

Open an issue with the **Bug report** form when a command fails, or the **App request** form to ask for a new app or task. Include the JSON output and which agent, model, and effort ran the command, so the problem can be run again the same way.

Reports are the main way this repo learns where a driver fails. Every driver is verified on only one or two machines, so a short report with the JSON output often leads to a fix that helps everyone using that app. If neither form fits, open a blank issue.

## Workflow

1. Fork this repository and create a short-lived branch from `main`.
2. Install dependencies with `bun install`.
3. Make your change and add deterministic unit tests using `FakeRunner` in `test/`.
4. Run `bun run verify` (`bun check` type check, then tests; the same command CI runs).
5. Open a Pull Request titled in Conventional Commits form, such as `fix(workbench): stop when two tabs share a name`, describing what you tested (unit tests vs. live OS run) and any app version or OS caveats.

Commits inside the branch use the same Conventional Commits form. Pull requests are squash-merged: the PR title becomes the one commit on `main`, with ` (#N)` added, and the line for that PR in the release notes.

If your PR is stacked on another PR, GitHub retargets it to `main` when the parent merges, but it still carries the parent's old commits: its diff shows the parent's changes, and it conflicts if you edited the same lines. Drop those commits with `git rebase --onto origin/main <parent's last commit> <your branch>`.

## Adding a new desktop app driver

Copy the Workbench driver; it is the reference example.

1. Create `src/apps/<app-name>/index.ts` on top of `DesktopSession` (`src/core/session.ts`). Keep everything about the app in that folder: process names and default paths as a table that `satisfies Record<OsKind, ...>`, plus any parsers.
2. Add `src/bin/<app-name>.ts` that declares its subcommands with `defineCommand` and calls `runCli` (`src/bin/cli.ts`). Add it to `package.json` `bin` and `scripts`.
3. Add `FakeRunner` tests in `test/` for the ways it can fail (focus loss, missing window, unexpected dialog, guard failure).
4. Update the **Status** table in `README.md` honestly (`Unit-tested`, `Verified live`, or `Untested`).

`bun run verify` fails with a message naming the fix if app code lands in `src/core/`, a path is hard-coded, or a CLI skips `src/bin/cli.ts`. The full rule list is in [`AGENTS.md`](AGENTS.md).

## Releases

Maintainers release from `main`:

1. Pick the version from the PR titles since the last tag: a `!` (breaking) bumps the minor version while on `0.x`, otherwise any `feat` bumps the minor version, otherwise bump the patch version.
2. Open a PR titled `chore(release): bump version to X.Y.Z` that changes `version` in `package.json`, and squash-merge it.
3. Run `gh release create vX.Y.Z --target main --generate-notes`. GitHub lists every merged PR title under "What's Changed". Add a short highlights paragraph on top when a change needs explaining, such as a breaking change or a security fix.

## Safety rules

- Keep passwords, tokens, connection strings, and private desktop screenshots out of commits and test fixtures.
- Fail closed on unexpected dialogs (including password prompts) instead of typing or reading credentials.
- Record live hardware verification explicitly (OS version, app version, and what passed or failed).
