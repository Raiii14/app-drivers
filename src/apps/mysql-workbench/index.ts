import { existsSync, mkdirSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import type { OsKind } from "../../core/platform.ts";
import type { DesktopSession } from "../../core/session.ts";
import { fail, ok, type Result, type WindowId } from "../../core/types.ts";

export interface CaptureQueryItem {
  readonly sqlPath: string;
  readonly outputPng: string;
}

export interface CaptureSummary {
  readonly windowId: WindowId;
  readonly captured: readonly string[];
}

const PROCESS_NAME = {
  windows: "MySQLWorkbench.exe",
  macos: "MySQLWorkbench",
  linux: "mysql-workbench",
} as const satisfies Record<OsKind, string>;

function defaultSleep(ms: number): void {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // Synchronous bounded wait for Workbench's custom-drawn Result Grid.
  }
}

export class WorkbenchAdapter {
  private readonly session: DesktopSession;
  private readonly sleepMs: (ms: number) => void;

  constructor(deps: { readonly session: DesktopSession; readonly sleepMs?: (ms: number) => void }) {
    this.session = deps.session;
    this.sleepMs = deps.sleepMs ?? defaultSleep;
  }

  private get appName(): string {
    return PROCESS_NAME[this.session.os];
  }

  assertActiveTab(params: {
    readonly windowId: WindowId;
    readonly expectedStem: string;
    readonly minMatchingTabs?: number;
  }): Result<void> {
    const tabs = this.session.find({
      app: this.appName,
      windowId: params.windowId,
      role: "tab",
      limit: 30,
    });
    if (!tabs.ok) return tabs;
    const matching = tabs.data.filter((t) => t.name === params.expectedStem);
    if (params.minMatchingTabs !== undefined && matching.length < params.minMatchingTabs) {
      return fail(
        "GUARD_FAILED",
        `Precondition failed: expected at least ${params.minMatchingTabs} "${params.expectedStem}" tab(s) (found ${matching.length}).`,
        "Aborting so a pre-existing user tab with the same name is never executed.",
      );
    }
    const selected = matching.filter((t) => t.states.includes("selected"));
    if (selected.length !== 1) {
      return fail(
        "GUARD_FAILED",
        `Precondition failed: expected tab "${params.expectedStem}" to be selected in Workbench (found ${selected.length}).`,
        "Aborting before execution so open user scripts cannot accidentally run.",
      );
    }
    return ok(undefined);
  }

  captureQueries(params: {
    readonly items: readonly CaptureQueryItem[];
    readonly headed: boolean;
    readonly gridSettleMs?: number;
  }): Result<CaptureSummary> {
    const pre = this.session.preflight();
    if (!pre.ok) return pre;

    const win = this.session.resolveWindow({ app: this.appName, titleIncludes: "MySQL Workbench" });
    if (!win.ok) return win;

    const captured: string[] = [];
    const settleMs = params.gridSettleMs ?? 2500;

    for (const item of params.items) {
      const absSql = resolve(item.sqlPath);
      if (!existsSync(absSql)) {
        return fail("INVALID_ARGS", `SQL file not found: ${absSql}`);
      }
      const stem = basename(absSql, extname(absSql));

      const focus = this.session.focusWindow(win.data.id, { headed: params.headed });
      if (!focus.ok) return focus;
      const checkFocus = this.session.assertFocused({ app: this.appName, windowId: win.data.id });
      if (!checkFocus.ok) return checkFocus;

      const beforeTabs = this.session.find({
        app: this.appName,
        windowId: win.data.id,
        role: "tab",
        limit: 30,
      });
      if (!beforeTabs.ok) return beforeTabs;
      const baselineSameName = beforeTabs.data.filter((t) => t.name === stem).length;

      const openKey = this.session.press({ keys: "<mod>+shift+o", app: this.appName, headed: params.headed });
      if (!openKey.ok) return openKey;

      const dlg = this.session.waitForWindow("Open SQL", 8_000);
      if (!dlg.ok) return dlg;

      const fields = this.session.find({
        app: this.appName,
        windowId: dlg.data,
        role: "textfield",
        name: "File name:",
      });
      if (!fields.ok) return fields;
      const targetField = fields.data[fields.data.length - 1];
      if (!targetField) {
        return fail("GUARD_FAILED", 'Could not find "File name:" textfield in Open SQL dialog.');
      }

      const setPath = this.session.setValue(targetField.refId, absSql);
      if (!setPath.ok) return setPath;

      const enter = this.session.press({ keys: "return", app: this.appName, headed: params.headed });
      if (!enter.ok) return enter;

      const back = this.session.waitForWindow("MySQL Workbench", 8_000);
      if (!back.ok) return back;

      // Design-by-Contract precondition before executing SQL.
      const preTab = this.assertActiveTab({
        windowId: win.data.id,
        expectedStem: stem,
        minMatchingTabs: baselineSameName + 1,
      });
      if (!preTab.ok) return preTab;

      const runSql = this.session.press({ keys: "<mod>+shift+return", app: this.appName, headed: params.headed });
      if (!runSql.ok) return runSql;

      this.sleepMs(settleMs);

      const postTab = this.assertActiveTab({
        windowId: win.data.id,
        expectedStem: stem,
        minMatchingTabs: baselineSameName + 1,
      });
      if (!postTab.ok) return postTab;

      mkdirSync(resolve(item.outputPng, ".."), { recursive: true });
      const shot = this.session.screenshotWindow(win.data.id, resolve(item.outputPng));
      if (!shot.ok) return shot;
      captured.push(shot.data);

      const closeTab = this.session.press({ keys: "<mod>+w", app: this.appName, headed: params.headed });
      if (!closeTab.ok) return closeTab;

      const remaining = this.session.find({
        app: this.appName,
        windowId: win.data.id,
        role: "tab",
        limit: 30,
      });
      if (!remaining.ok) return remaining;
      const remainingSameName = remaining.data.filter((t) => t.name === stem).length;
      if (remainingSameName > baselineSameName) {
        return fail(
          "GUARD_FAILED",
          `Postcondition failed: tab "${stem}" did not close after Ctrl+W (${remainingSameName} open vs ${baselineSameName} baseline).`,
        );
      }
    }

    return ok({ windowId: win.data.id, captured });
  }
}

export function buildCaptureItems(params: {
  readonly sqlFiles: readonly string[];
  readonly outDir: string;
}): readonly CaptureQueryItem[] {
  return params.sqlFiles.map((sqlPath) => {
    const stem = basename(sqlPath, extname(sqlPath));
    return { sqlPath, outputPng: join(params.outDir, `${stem}.png`) };
  });
}
