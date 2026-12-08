# app-drivers

Agent-first CLI drivers built on [Vercel Labs `agent-desktop`](https://github.com/vercel-labs/agent-desktop) for driving desktop apps reliably with Design-by-Contract guards, fail-fast circuit breakers, and structured log oracles.

No API keys are required. Each command prints one JSON envelope (`{ ok: true, data }` or `{ ok: false, error }`) so any AI coding agent (Claude, ChatGPT/Codex, Gemini/Antigravity, Cursor, OpenCode) can invoke it directly.

## Benchmark

Windows 11, Claude Sonnet 5.5 (`medium`), **1 trial per method**. Task: launch MySQL Workbench, connect to `Local instance MYSQL80`, run 5 SQL files, save 5 PNGs, and close opened tabs without touching 4 existing tabs.

*Lower is better for all raw numbers. Relative deltas compare against Claude Desktop Computer Use (baseline).*

```mermaid
xychart-beta horizontal
    title "Total Tokens (millions, lower is better)"
    x-axis ["app-drivers", "Computer Use", "Raw agent-desktop"]
    y-axis "Tokens (M)" 0 --> 5
    bar [1.41, 4.45, 4.46]
```

```mermaid
xychart-beta horizontal
    title "Active Time (seconds, lower is better)"
    x-axis ["app-drivers", "Computer Use", "Raw agent-desktop"]
    y-axis "Seconds" 0 --> 420
    bar [192.2, 239.8, 383.4]
```

| Method | Active time | Tool calls | Total tokens | 5-hr quota |
| :--- | :--- | :--- | :--- | :--- |
| **`app-drivers` (this repo)** | **`192.2 s`** (`1.25x` faster) | **`15`** (`-58%`) | **`1.41M`** (`-68%`) | **`-2%`** (`-33%`) |
| Raw `agent-desktop` CLI | `383.4 s` (`0.6x`) | `42` (`+17%`) | `4.46M` (`+0%`) | `-3%` (`0%`) |
| Claude Desktop Computer Use | `239.8 s` (baseline) | `36` (baseline) | `4.45M` (baseline) | `-3%` (baseline) |

All three methods passed `5/5` captures. Raw `agent-desktop` left 1 stray `unconnected` tab open; the other two left Workbench clean.

<details>
<summary>Token breakdown (cached vs. uncached)</summary>

| Method | Uncached input | Cache write | Cache read | Output | Total tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **`app-drivers` (this repo)** | **`40`** | **`73,771`** | **`1,334,049`** | **`5,936`** | **`1,413,796`** |
| Raw `agent-desktop` CLI | `90` | `112,631` | `4,327,277` | `17,336` | `4,457,334` |
| Claude Desktop Computer Use | `78` | `140,943` | `4,296,945` | `11,970` | `4,449,936` |

</details>

<details>
<summary>Tool-call breakdown by method (why token counts differ)</summary>

| Method | Primary desktop calls | File / image reads | Other calls | Total calls |
| :--- | :--- | :--- | :--- | ---: |
| **`app-drivers` (this repo)** | `10` `PowerShell` (`workbench` CLI + launch) | `2` `Read` | `3` (`ToolSearch`, thread send) | **`15`** |
| Raw `agent-desktop` CLI | `25` `Bash` (raw CLI retries) | `14` `Read` | `3` (`ToolSearch`, thread send) | `42` |
| Claude Desktop Computer Use | `27` `computer_batch` (`28` screenshots) | `2` `Read` | `7` (`update_plan`, `request_access`, shell, `ToolSearch`) | `36` |

</details>

### Tradeoffs

- **Pilot sample size.** 1 trial per method on one Windows 11 machine; human password waits are excluded from active time, and weekly `%` is omitted due to 1% rounding noise.
- **Default pane height.** `app-drivers` leaves Workbench's splitter untouched (first 4 result rows visible per PNG). Computer Use hid the Output pane and showed all `10`..`13` rows.
- **Separate launch step.** The `workbench` CLI captured all 5 queries in `55 s`; the other `137 s` was launching and connecting Workbench first.

## Setup

- [Bun](https://bun.sh) 1.3+ (or Node.js 24+ using standard `node:*` APIs)
- Target desktop app installed locally (for example MySQL Workbench 8.0 or Tableau Desktop 2026.3)

### Local

```bash
git clone https://github.com/Raiii14/app-drivers.git
cd app-drivers
bun install
```

`agent-desktop` is listed in `optionalDependencies` and `trustedDependencies`, and resolved automatically from `node_modules/.bin` first.

### Global

If you already installed `agent-desktop` globally (`npm install -g agent-desktop`), the runner falls back to `agent-desktop` on `PATH`, or you can set `AGENT_DESKTOP_BIN` to an explicit executable path.

## Commands

```bash
# Check OS accessibility and detect isolated desktops (e.g. Antigravity exebox on Windows)
bun run workbench preflight

# Capture MySQL Workbench SQL + Result Grid screenshots with tab-selection guards
bun run workbench capture-queries --queries-dir ./queries --out-dir ./screenshots --headed

# Parse Tableau Desktop JSONL logs for logical query errors (latest PID by default)
bun run tableau check-log
bun run tableau check-log --log "D:\Documents\tableau\Logs\log.txt"
```

## Architecture

- `src/core/types.ts`. Branded `WindowId` and `ElementRef` with boundary type guards and `Result<T>` discriminated unions.
- `src/core/runner.ts`. `RunnerAdapter` seam (`AgentDesktopRunner` for real CLI, `FakeRunner` in `test/`).
- `src/core/platform.ts`. `PlatformAdapter` seam (`WindowsPlatform`, `MacPlatform`, `LinuxPlatform`).
- `src/core/session.ts`. Deep `DesktopSession` module (transport preflight, dynamic window lookup, focus circuit breaker).
- `src/core/log-oracle.ts`. Pure Tableau JSONL log parser (`end-qp.logical-query`).
- `src/apps/mysql-workbench/`. Workbench adapter with fail-closed `assertActiveTab` before SQL execution.
- `src/apps/tableau-desktop/`. Tableau adapter with structured log verification.

## Status

| Area | Status | Notes |
| --- | --- | --- |
| Core guards, circuit breakers, log oracle (`bun test`) | Verified | Unit-tested via `FakeRunner` replaying real failures (`EnumWindows` isolation, focus loss, wrong active tab, Tableau `1B885FB3`). |
| Windows 11 + `agent-desktop 1.4.0` + MySQL Workbench 8.0 | Verified live | Verified end-to-end on Windows 11 (`5/5` queries captured cleanly, including duplicate pre-existing tab names). |
| Windows 11 + Tableau Desktop 2026.3 JSONL log oracle | Battle-tested | Verified live against real `D:\Documents\tableau\Logs\log.txt`. |
| macOS and Linux platform adapters | Untested | Implemented via `PlatformAdapter`, not yet tested on macOS/Linux hardware. |
| Models smaller than Claude Sonnet 5.5 | Untested | Designed to work with any tool-calling model; tested primarily with Claude Sonnet 5.5 and Gemini 4 Neon. |

## Development

```bash
bun test
bun run typecheck
```
