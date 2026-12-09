# AGENTS.md

Rules for agents changing this repo. To add an app, copy `src/apps/mysql-workbench/` and `src/bin/workbench.ts`, then follow [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Done means

`bun run verify` exits `0` (`bun check` type check, then all tests; the same command CI runs), and the **Status** table in `README.md` says what was unit-tested and what was run live on a real app.

## Rules and what enforces them

| Rule | Enforced by |
| :--- | :--- |
| App names, log paths, and parsers live in `src/apps/<app>/`, keyed by `OsKind`. `src/core/` knows no app. | `test/architecture.test.ts` |
| Per-OS values cover every OS. | `satisfies Record<OsKind, …>` (`bun check`) |
| No machine-specific absolute paths in `src/`. Build paths from `os.homedir()` or take a flag. | `test/architecture.test.ts` |
| Every CLI uses `defineCommand` and `runCli` from `src/bin/cli.ts`, which prints exactly one JSON `Result` and exits `0` or `1`. | `test/architecture.test.ts`, `test/cli.test.ts` |
| Every CLI is listed in `package.json` `bin` and `scripts`. | `test/architecture.test.ts` |
| Every `agent-desktop` call goes through `DesktopSession` and `RunnerAdapter`, so tests run offline with `FakeRunner`. Only `src/core/runner.ts` starts processes. | `test/architecture.test.ts` |
| Check the window, focus, and active tab before sending input, and fail closed on unexpected dialogs. | Review, plus a `FakeRunner` test per guard |
| Scripted `FakeRunner` replies match the calls the code makes, in order. | `FakeRunner` throws on a mismatched command |
| Parsing matches real `agent-desktop` output. Record new fixtures in `test/fixtures/agent-desktop-<version>-<os>/` when it changes, with names and paths anonymized. | `test/agent-desktop-contract.test.ts` |
| Failures caused by anything but the caller's input carry a bug-report link. | `src/bin/cli.ts`, `test/cli.test.ts` |
| Every fixed bug or UI quirk gets a `FakeRunner` test in `test/` that failed before the fix. | Review |
| PR titles use Conventional Commits (`type(scope): description`). Squash merge turns the title into the commit on `main`. | Repo settings (squash only, PR title), plus review |

When a rule marked "Review" gets broken twice, replace it with a check.

## Working with the user

- Before any `--headed` command, tell the user to keep hands off the mouse and keyboard until it finishes. If a password or login dialog appears, stop and ask; never type credentials.
