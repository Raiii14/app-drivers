# agent-desktop-apps

Agent-first CLI adapters built on [Vercel Labs `agent-desktop`](https://github.com/vercel-labs/agent-desktop) for driving desktop apps reliably with Design-by-Contract guards, fail-fast circuit breakers, and structured log oracles.

No API keys are required. Each command prints one JSON envelope (`{ ok: true, data }` or `{ ok: false, error }`) so any AI coding agent (Claude, ChatGPT/Codex, Gemini/Antigravity, Cursor, OpenCode) can invoke it directly.

## Requirements and setup

- [Bun](https://bun.sh) 1.3+ (or Node.js 24+ using standard `node:*` APIs)
- Target desktop app installed locally (for example MySQL Workbench 8.0 or Tableau Desktop 2026.3)

### Option A: Repo-local install (recommended, zero global installs)

```bash
git clone https://github.com/Raiii14/agent-desktop-apps.git
cd agent-desktop-apps
bun install
```

`agent-desktop` is listed in `optionalDependencies` and `trustedDependencies`, and resolved automatically from `node_modules/.bin` first.

### Option B: Existing global `agent-desktop` install

If you already installed `agent-desktop` globally (`npm install -g agent-desktop`), the runner falls back to `agent-desktop` on `PATH`, or you can set `AGENT_DESKTOP_BIN` to an explicit executable path.

## Commands

```bash
# Check OS accessibility and detect isolated desktops (e.g. Antigravity exebox on Windows)
bun run wb-ctl preflight

# Capture MySQL Workbench SQL + Result Grid screenshots with tab-selection guards
bun run wb-ctl capture-queries --queries-dir ./queries --out-dir ./screenshots --headed

# Parse Tableau Desktop JSONL logs for logical query errors (latest PID by default)
bun run tableau-ctl check-log
bun run tableau-ctl check-log --log "D:\Documents\tableau\Logs\log.txt"
```

## Architecture

- `src/core/types.ts`. Branded `WindowId` and `ElementRef` with boundary type guards and `Result<T>` discriminated unions.
- `src/core/runner.ts`. `RunnerAdapter` seam (`AgentDesktopRunner` for real CLI, `FakeRunner` in `test/`).
- `src/core/platform.ts`. `PlatformAdapter` seam (`WindowsPlatform`, `MacPlatform`, `LinuxPlatform`).
- `src/core/session.ts`. Deep `DesktopSession` module (transport preflight, dynamic window lookup, focus circuit breaker).
- `src/core/log-oracle.ts`. Pure Tableau JSONL log parser (`end-qp.logical-query`).
- `src/apps/mysql-workbench/`. Workbench adapter with fail-closed `assertActiveTab` before SQL execution.
- `src/apps/tableau-desktop/`. Tableau adapter with structured log verification.

## What is battle-tested vs. untested

| Area | Status | Notes |
| --- | --- | --- |
| Core guards, circuit breakers, log oracle (`bun test`) | Verified | Unit-tested via `FakeRunner` replaying real failures (`EnumWindows` isolation, focus loss, wrong active tab, Tableau `1B885FB3`). |
| Windows 11 + `agent-desktop 1.4.0` + MySQL Workbench 8.0 | Battle-tested (workflow) | Proven in real runs with Claude Sonnet 5.5 and Gemini 4 Neon. TypeScript port of `capture-queries` still needs a live smoke run. |
| Windows 11 + Tableau Desktop 2026.3 JSONL log oracle | Battle-tested | Verified live against real `D:\Documents\tableau\Logs\log.txt`. |
| macOS and Linux platform adapters | Untested | Implemented via `PlatformAdapter`, not yet tested on macOS/Linux hardware. |
| Models smaller than Claude Sonnet 5.5 | Untested | Designed to work with any tool-calling model; tested primarily with Claude Sonnet 5.5 and Gemini 4 Neon. |

## Development

```bash
bun test
bun run typecheck
```
