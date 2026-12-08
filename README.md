# app-drivers

A faster, lower-token way for AI agents to control desktop apps, built on [Vercel Labs `agent-desktop`](https://github.com/vercel-labs/agent-desktop).

Works with any AI agent that can run shell commands (Claude, Codex, Gemini, Cursor, OpenCode). Use native CLIs first when an app exposes one (such as `mysql` for running queries); use `app-drivers` for closed-source or GUI-only workflows where you must drive the real desktop app. Every command checks window focus and active-tab guards before sending input, stops on failure, and prints one JSON result (`{ ok: true, data }` or `{ ok: false, error }`) with no API keys required.

## Benchmark

Windows 11, Claude Sonnet 5.5 (medium), **1 trial per method**. Task: launch MySQL Workbench, connect to `Local instance MYSQL80`, run 5 SQL files, save 5 PNGs, and close opened tabs without touching 4 existing tabs.

![Benchmark](./docs/benchmark.svg)

*Baseline: Claude Desktop Computer Use (1.0x). Higher multiplier means faster or fewer calls/tokens.*

| Method | Time | Tool calls | Total tokens | 5-hr quota |
| :--- | ---: | ---: | ---: | ---: |
| **app-drivers** | **192.2 s** (1.25x) | **15** (2.4x) | **1.41M** (3.15x) | **-2%** |
| Claude Desktop Computer Use | 239.8 s (1.0x) | 36 (1.0x) | 4.45M (1.0x) | -3% |
| Raw agent-desktop CLI | 383.4 s (0.6x) | 42 (0.9x) | 4.46M (1.0x) | -3% |

All three methods passed 5/5 captures. Raw agent-desktop left 1 stray `unconnected` tab open; the other two left Workbench clean.

Claude Computer Use relies on repeated desktop screenshots (28 in this task) to see where to click. Raw `agent-desktop` uses accessibility JSON instead, but a cold agent still spent 42 calls discovering Workbench quirks and reading screenshots. `app-drivers` packages the verified workflow into one command, cutting the loop to 15 calls and 3.15x fewer tokens.

<details>
<summary>Token breakdown (cached vs. uncached)</summary>

| Method | Uncached input | Cache write | Cache read | Output | Total tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **app-drivers** | **40** | **73,771** | **1,334,049** | **5,936** | **1,413,796** |
| Claude Desktop Computer Use | 78 | 140,943 | 4,296,945 | 11,970 | 4,449,936 |
| Raw agent-desktop CLI | 90 | 112,631 | 4,327,277 | 17,336 | 4,457,334 |

</details>

<details>
<summary>Tool-call breakdown by method</summary>

| Method | Primary desktop calls | File / image reads | Other calls | Total calls |
| :--- | :--- | :--- | :--- | ---: |
| **app-drivers** | 10 PowerShell (workbench CLI + launch) | 2 Read | 3 (ToolSearch, thread send) | **15** |
| Claude Desktop Computer Use | 27 computer_batch (28 screenshots) | 2 Read | 7 (update_plan, request_access, shell, ToolSearch) | 36 |
| Raw agent-desktop CLI | 25 Bash (raw CLI retries) | 14 Read | 3 (ToolSearch, thread send) | 42 |

</details>

### Tradeoffs

- **Pilot sample size.** 1 trial per method on one Windows 11 machine. Human password waits are excluded from `Time`, and weekly `%` is omitted due to 1% rounding noise.
- **Default pane height.** `app-drivers` leaves Workbench's splitter untouched (first 4 result rows visible per PNG). Claude Computer Use hid the Output pane and showed all 10 to 13 rows.
- **Separate launch step.** The `workbench` CLI captured all 5 queries in 55 s; the other 137 s went to launching and connecting Workbench first.

## Agents

Point any AI agent at this repo in `AGENTS.md`, `CLAUDE.md`, or a direct prompt:

```markdown
For MySQL Workbench screenshots or Tableau Desktop log checks, use the CLIs in /path/to/app-drivers:
- `bun run workbench preflight` before any desktop action
- `bun run workbench capture-queries --queries-dir <dir> --out-dir <dir> --headed`
- `bun run tableau check-log [--log <path>]`
Parse stdout as JSON (`{ ok: true, data }` or `{ ok: false, error }`) and stop if `ok` is `false`.
```

## Setup

- [Bun](https://bun.sh) 1.3+ (or Node.js 24+ using standard `node:*` APIs)
- Target desktop app installed locally (MySQL Workbench 8.0 or Tableau Desktop 2026.3)

### Local

```bash
git clone https://github.com/Raiii14/app-drivers.git
cd app-drivers
bun install
```

`agent-desktop` is declared in `optionalDependencies` and `trustedDependencies`, and resolved from `node_modules/.bin` first.

### Global

If `agent-desktop` is already installed globally (`npm install -g agent-desktop`), the runner falls back to `agent-desktop` on `PATH`, or you can set `AGENT_DESKTOP_BIN` to an explicit executable path.

## Commands

```bash
# Check OS accessibility and detect isolated Windows desktops (e.g. Antigravity exebox)
bun run workbench preflight

# Capture MySQL Workbench SQL + Result Grid screenshots with tab-selection guards
bun run workbench capture-queries --queries-dir ./queries --out-dir ./screenshots --headed

# Parse Tableau Desktop JSONL logs for logical query errors (latest PID by default)
bun run tableau check-log
bun run tableau check-log --log "D:\Documents\tableau\Logs\log.txt"
```

## Architecture

| Path | Role |
| :--- | :--- |
| `src/core/types.ts` | Branded `WindowId` and `ElementRef` with boundary guards and `Result<T>` unions |
| `src/core/runner.ts` | `RunnerAdapter` seam (`AgentDesktopRunner` for CLI, `FakeRunner` in tests) |
| `src/core/platform.ts` | `PlatformAdapter` seam (`WindowsPlatform`, `MacPlatform`, `LinuxPlatform`) |
| `src/core/session.ts` | `DesktopSession` (transport preflight, window lookup, focus circuit breaker) |
| `src/core/log-oracle.ts` | Pure Tableau JSONL log parser (`end-qp.logical-query`) |
| `src/apps/mysql-workbench/` | Workbench driver with fail-closed active-tab and duplicate-tab-count guards |
| `src/apps/tableau-desktop/` | Tableau driver with structured log verification |

## Status

| Area | Status | Notes |
| :--- | :--- | :--- |
| Core guards, circuit breakers, log oracle (`bun test`) | Unit-tested | 8 tests via `FakeRunner` covering `EnumWindows` isolation, focus loss, wrong active tab, duplicate tab names, and Tableau `1B885FB3`. |
| Windows 11 + `agent-desktop 1.4.0` + MySQL Workbench 8.0 | Verified live | Verified end-to-end on Windows 11 (5/5 queries captured cleanly, including duplicate pre-existing tab names). |
| Windows 11 + Tableau Desktop 2026.3 JSONL log oracle | Verified live | Verified live against real `D:\Documents\tableau\Logs\log.txt` (135/135 queries parsed). Log verification only; creating charts, dashboards, or driving Tableau's GUI canvas is not built or tested yet. |
| Additional desktop apps | Planned | New drivers can be added under `src/apps/` on top of `DesktopSession`, and each app needs live testing for its own shortcuts, dialogs, and UI quirks. |
| macOS and Linux platform adapters | Untested | Implemented via `PlatformAdapter`, not yet tested on macOS or Linux hardware. |
| Models smaller than Claude Sonnet 5.5 | Untested | Built for any tool-calling model; tested so far with Claude Sonnet 5.5 and Gemini 4 Neon. |

## Development

```bash
bun test
bun run typecheck
```
