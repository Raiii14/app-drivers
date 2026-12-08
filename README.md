# app-drivers

A faster, lower-token way for AI agents to control desktop apps, built on [Vercel Labs `agent-desktop`](https://github.com/vercel-labs/agent-desktop).

Works with any AI agent that can run shell commands (Claude, Codex, Gemini, Cursor, OpenCode). Use native CLIs first when an app exposes one (such as `mysql` for running queries); use `app-drivers` for closed-source or GUI-only workflows where you must drive the real desktop app (such as Tableau Desktop or capturing result screenshots in MySQL Workbench). Every command checks window focus and active-tab guards before sending input, stops on failure, and prints one JSON result (`{ ok: true, data }` or `{ ok: false, error }`) with no API keys required.

### What a driver is

A driver is a small program for one app that already knows that app's windows, keyboard shortcuts, dialogs, and traps. Without one, an agent clicks through the app step by step and learns its quirks by trial and error. With one, the agent runs a single command such as `bun run workbench capture-queries`, and the driver does the steps, checks each one, and stops if anything looks wrong. Each app has its own driver in `src/apps/<app>/`, the same way [Appium](https://appium.io/docs/en/latest/intro/drivers/) has one driver per platform.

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

Claude Computer Use relies on repeated desktop screenshots (28 in this task) to see where to click. Raw `agent-desktop` uses accessibility JSON instead, but an agent starting from scratch still spent 42 calls discovering Workbench quirks and reading screenshots. `app-drivers` packages the verified workflow into one command, cutting the loop to 15 calls and 3.15x fewer tokens.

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

## Usage

After running [Setup](#setup), give your AI agent your normal end-to-end task and mention `/path/to/app-drivers` for any GUI-only desktop step:

```text
Read instructions.pdf, create the MySQL schema, write and run all required SQL queries, and save MySQL Workbench screenshots of each query result to ./screenshots. For any GUI-only desktop step, use /path/to/app-drivers and warn me before taking control of the keyboard or mouse.
```

- **Stay hands-off during GUI steps.** Commands using `--headed` control the real keyboard and window focus. Do not touch your mouse or keyboard until the step finishes. If another window takes focus, the driver stops automatically instead of typing into the wrong app.
- **Use at your own discretion and verify outputs.** `app-drivers` automates repeatable, time-consuming desktop steps (running queries, capturing screenshots, checking logs). Always review generated schemas, SQL results, and saved screenshots before submitting or shipping work.
- **Report what breaks.** Each driver is tested on few machines, so your report is often the first sign a step fails on another OS or app version. When a command fails for a reason other than wrong input, its JSON error includes a `report` link to the bug form. Your agent can fill in the form from the command and its output.
- **Optional persistent rule.** If you use this repo often, you can add a one-line pointer in your own `CLAUDE.md` or `AGENTS.md` (for example: `"For GUI-only desktop steps, check /path/to/app-drivers first and warn me before running headed actions."`). Point to the repo path instead of copying specific commands so your file stays current as new app drivers are added.

## Setup

- [Bun](https://bun.sh) 1.3+ (or Node.js 24+ using standard `node:*` APIs)
- Target desktop app installed locally (MySQL Workbench 8.0 or Tableau Desktop 2026.3)

### Local

```bash
git clone https://github.com/Raiii14/app-drivers.git
cd app-drivers
bun install
```

`agent-desktop` is declared in `optionalDependencies` and `trustedDependencies`, and the local install is used first.

### Global

If `agent-desktop` is already installed globally (`npm install -g agent-desktop`), the runner finds it on `PATH`. To pick a specific copy, set `AGENT_DESKTOP_BIN` to its executable. On Windows, point it at the `.exe` inside `node_modules/agent-desktop/bin/`, not npm's `agent-desktop.cmd`: commands are never run through `cmd.exe`, because it splits arguments at spaces and treats `&` as a second command.

## Commands

```bash
# Check OS accessibility and detect isolated Windows desktops (e.g. Antigravity exebox)
bun run workbench preflight

# Capture MySQL Workbench SQL + Result Grid screenshots with tab-selection guards
bun run workbench capture-queries --queries-dir ./queries --out-dir ./screenshots --headed

# Parse Tableau Desktop JSONL logs for logical query errors (latest PID by default).
# Without --log it reads ~/Documents/My Tableau Repository/Logs/log.txt (Windows and macOS).
bun run tableau check-log
bun run tableau check-log --log ./logs/log.txt
```

## Architecture

| Path | Role |
| :--- | :--- |
| `src/core/types.ts` | Branded `WindowId` and `ElementRef` with boundary guards and `Result<T>` unions |
| `src/core/runner.ts` | `RunnerAdapter` seam (`AgentDesktopRunner` for CLI, `FakeRunner` in tests) |
| `src/core/platform.ts` | `OsKind` detection and `<mod>` shortcut keys; knows no app |
| `src/core/session.ts` | `DesktopSession` (transport preflight, window lookup, focus circuit breaker) |
| `src/apps/mysql-workbench/` | Workbench driver with fail-closed active-tab and duplicate-tab-count guards (reference example for new apps) |
| `src/apps/tableau-desktop/` | Tableau driver and its JSONL log parser (`end-qp.logical-query`) |
| `src/bin/cli.ts` | `defineCommand` and `runCli`: typed flags via `node:util` `parseArgs`, one JSON result per run |

## Status

| Area | Status | Notes |
| :--- | :--- | :--- |
| Core guards, circuit breakers, log oracle (`bun test`) | Unit-tested | Tests via `FakeRunner` covering `EnumWindows` isolation, focus loss, wrong active tab, duplicate tab names, and Tableau `1B885FB3`. |
| Windows 11 + `agent-desktop 1.4.0` + MySQL Workbench 8.0 | Verified live | Verified end-to-end on Windows 11 (5/5 queries captured cleanly, including duplicate pre-existing tab names). |
| Windows 11 + Tableau Desktop 2026.3 JSONL log oracle | Verified live | Verified live against a real Tableau log (135/135 queries parsed). Log verification only; creating charts, dashboards, or driving Tableau's GUI canvas is not built or tested yet. |
| Additional desktop apps | Planned | New drivers can be added under `src/apps/` on top of `DesktopSession`, and each app needs live testing for its own shortcuts, dialogs, and UI quirks. |
| macOS and Linux | Untested | Per-OS process names and paths are filled in, not yet tested on macOS or Linux hardware. |
| Models smaller than Claude Sonnet 5.5 | Untested | Built for any tool-calling model; tested so far with Claude Sonnet 5.5 and Gemini 4 Neon. |

## Development

```bash
bun run verify   # bun check (type check) and bun test, the same command CI runs
```
