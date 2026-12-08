import type { PlatformAdapter } from "./platform.ts";
import type { RunnerAdapter } from "./runner.ts";
import {
  fail,
  isElementRef,
  isRecord,
  isWindowId,
  ok,
  type ElementMatch,
  type ElementRef,
  type Result,
  type WindowId,
  type WindowInfo,
} from "./types.ts";

export interface PreflightReport {
  readonly platform: string;
  readonly version: string;
  readonly windowCount: number;
}

function parseWindowInfo(raw: unknown): WindowInfo | undefined {
  if (!isRecord(raw) || !isWindowId(raw.id)) return undefined;
  const app =
    typeof raw.app_name === "string"
      ? raw.app_name
      : typeof raw.app === "string"
        ? raw.app
        : "";
  const title = typeof raw.title === "string" ? raw.title : "";
  const isFocused = raw.is_focused === true;
  let bounds: WindowInfo["bounds"];
  if (
    isRecord(raw.bounds) &&
    typeof raw.bounds.x === "number" &&
    typeof raw.bounds.y === "number" &&
    typeof raw.bounds.width === "number" &&
    typeof raw.bounds.height === "number"
  ) {
    bounds = {
      x: raw.bounds.x,
      y: raw.bounds.y,
      width: raw.bounds.width,
      height: raw.bounds.height,
    };
  }
  return bounds === undefined ? { id: raw.id, app, title, isFocused } : { id: raw.id, app, title, isFocused, bounds };
}

function parseElementMatch(raw: unknown): ElementMatch | undefined {
  if (!isRecord(raw) || !isElementRef(raw.ref_id)) return undefined;
  const role = typeof raw.role === "string" ? raw.role : "";
  const name = typeof raw.name === "string" ? raw.name : "";
  const states = Array.isArray(raw.states) ? raw.states.filter((s): s is string => typeof s === "string") : [];
  const value = typeof raw.value === "string" ? raw.value : undefined;
  return value === undefined ? { refId: raw.ref_id, role, name, states } : { refId: raw.ref_id, role, name, states, value };
}

export class DesktopSession {
  readonly runner: RunnerAdapter;
  readonly platform: PlatformAdapter;

  constructor(deps: { readonly runner: RunnerAdapter; readonly platform: PlatformAdapter }) {
    this.runner = deps.runner;
    this.platform = deps.platform;
  }

  preflight(): Result<PreflightReport> {
    const status = this.runner.exec(["status"]);
    if (!status.ok) {
      if (status.error.code === "ENOENT") {
        return fail(
          "MISSING_BINARY",
          "agent-desktop executable not found.",
          "Run `bun install` in this repo or `npm install -g agent-desktop`.",
        );
      }
      return fail("RUNNER_ERROR", status.error.message);
    }

    const sData = isRecord(status.data) ? status.data : {};
    const version = typeof sData.version === "string" ? sData.version : "unknown";
    const platformName = typeof sData.platform === "string" ? sData.platform : this.platform.os;
    const perms = isRecord(sData.permissions) ? sData.permissions : {};
    const acc = isRecord(perms.accessibility) ? perms.accessibility : {};
    if (acc.state === "denied") {
      return fail(
        "PERMISSION_DENIED",
        "OS accessibility permission is denied for agent-desktop.",
        "Grant Accessibility permission in OS settings and rerun preflight.",
      );
    }

    const windows = this.listWindows();
    if (!windows.ok) {
      return windows;
    }
    return ok({ platform: platformName, version, windowCount: windows.data.length });
  }

  listWindows(app?: string): Result<readonly WindowInfo[]> {
    const args = app ? ["list-windows", "--app", app] : ["list-windows"];
    const res = this.runner.exec(args);
    if (!res.ok) {
      if (/EnumWindows failed/i.test(res.error.message)) {
        return fail(
          "ISOLATED_DESKTOP",
          "Cannot enumerate desktop windows (isolated Windows desktop such as Antigravity exebox).",
          "Run from a normal desktop terminal, Claude Code CLI, or via `agent-desktop mcp`.",
        );
      }
      return fail("RUNNER_ERROR", `${res.error.code}: ${res.error.message}`);
    }
    if (!Array.isArray(res.data)) {
      return fail("RUNNER_ERROR", "list-windows returned non-array data");
    }
    const parsed = res.data.map(parseWindowInfo).filter((w): w is WindowInfo => w !== undefined);
    return ok(parsed);
  }

  resolveWindow(params: { readonly app: string; readonly titleIncludes?: string }): Result<WindowInfo> {
    const list = this.listWindows(params.app);
    if (!list.ok) return list;
    const needle = params.titleIncludes?.toLowerCase();
    const match = needle
      ? list.data.find((w) => w.title.toLowerCase().includes(needle))
      : list.data[0];
    if (!match) {
      return fail(
        "WINDOW_NOT_FOUND",
        `No window found for app "${params.app}"${params.titleIncludes ? ` matching "${params.titleIncludes}"` : ""}.`,
        `Open ${params.app} on the active desktop workspace and retry.`,
      );
    }
    return ok(match);
  }

  assertFocused(params: { readonly app: string; readonly windowId?: WindowId }): Result<WindowInfo> {
    const list = this.listWindows(params.app);
    if (!list.ok) return list;
    const focused = list.data.find(
      (w) => w.isFocused && (params.windowId === undefined || w.id === params.windowId),
    );
    if (!focused) {
      return fail(
        "FOCUS_LOST",
        `Circuit breaker tripped: "${params.app}" is not the focused window.`,
        "Keep hands off mouse/keyboard (no Alt+Tab) while headed actions run.",
      );
    }
    return ok(focused);
  }

  focusWindow(windowId: WindowId, opts: { readonly headed: boolean }): Result<void> {
    const args = ["focus-window", "--window-id", windowId];
    if (opts.headed) args.push("--headed");
    const res = this.runner.exec(args);
    if (!res.ok) return fail("RUNNER_ERROR", res.error.message);
    return ok(undefined);
  }

  find(params: {
    readonly app: string;
    readonly windowId: WindowId;
    readonly role: string;
    readonly name?: string;
    readonly limit?: number;
  }): Result<readonly ElementMatch[]> {
    const args = ["find", "--app", params.app, "--window-id", params.windowId, "--role", params.role];
    if (params.name) args.push("--name", params.name);
    if (params.limit !== undefined) args.push("--limit", String(params.limit));
    const res = this.runner.exec(args);
    if (!res.ok) return fail("RUNNER_ERROR", res.error.message);
    const matchesRaw = isRecord(res.data) && Array.isArray(res.data.matches) ? res.data.matches : [];
    const matches = matchesRaw.map(parseElementMatch).filter((m): m is ElementMatch => m !== undefined);
    return ok(matches);
  }

  press(params: { readonly keys: string; readonly app: string; readonly headed: boolean }): Result<void> {
    const args = ["press", this.platform.shortcut(params.keys), "--app", params.app];
    if (params.headed) args.push("--headed");
    const res = this.runner.exec(args);
    if (!res.ok) return fail("RUNNER_ERROR", res.error.message);
    return ok(undefined);
  }

  setValue(refId: ElementRef, value: string): Result<void> {
    const res = this.runner.exec(["set-value", refId, value]);
    if (!res.ok) return fail("RUNNER_ERROR", res.error.message);
    return ok(undefined);
  }

  waitForWindow(titleContains: string, timeoutMs = 8_000): Result<WindowId> {
    const res = this.runner.exec(["wait", "--window", titleContains, "--timeout", String(timeoutMs)]);
    if (!res.ok) return fail("RUNNER_ERROR", res.error.message);
    const win = isRecord(res.data) && isRecord(res.data.window) ? res.data.window : undefined;
    if (!win || !isWindowId(win.id)) {
      return fail("WINDOW_NOT_FOUND", `Window "${titleContains}" did not return a valid WindowId.`);
    }
    return ok(win.id);
  }

  screenshotWindow(windowId: WindowId, outputPath: string): Result<string> {
    const res = this.runner.exec(["screenshot", outputPath, "--window-id", windowId]);
    if (!res.ok) return fail("RUNNER_ERROR", res.error.message);
    return ok(outputPath);
  }
}
