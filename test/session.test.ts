import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { WorkbenchAdapter } from "../src/apps/mysql-workbench/index.ts";
import { WindowsPlatform } from "../src/core/platform.ts";
import { resolveAgentDesktopBinary } from "../src/core/runner.ts";
import { DesktopSession } from "../src/core/session.ts";
import { FakeRunner } from "./fake-runner.ts";

describe("DesktopSession and WorkbenchAdapter failure regressions", () => {
  test("preflight detects Antigravity exebox EnumWindows isolation", () => {
    const runner = new FakeRunner([
      {
        ok: true,
        command: "status",
        data: { version: "1.4.0", platform: "windows", permissions: { accessibility: { state: "granted" } } },
      },
      {
        ok: false,
        command: "list-windows",
        error: { code: "INTERNAL", message: "EnumWindows failed to enumerate top-level windows" },
      },
    ]);
    const session = new DesktopSession({ runner, platform: new WindowsPlatform() });
    const res = session.preflight();
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, "ISOLATED_DESKTOP");
      assert.match(res.error.fix ?? "", /agent-desktop mcp/);
    }
  });

  test("circuit breaker aborts when user Alt+Tabs away from Workbench", () => {
    const runner = new FakeRunner([
      {
        ok: true,
        command: "list-windows",
        data: [{ id: "w-100", app: "MySQLWorkbench.exe", title: "MySQL Workbench", is_focused: false }],
      },
    ]);
    const session = new DesktopSession({ runner, platform: new WindowsPlatform() });
    const res = session.assertFocused({ app: "MySQLWorkbench.exe" });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, "FOCUS_LOST");
    }
  });

  test("captureQueries aborts before Ctrl+Shift+Enter if wrong tab is selected", () => {
    const dir = mkdtempSync(join(tmpdir(), "wb-guard-"));
    try {
      const sqlFile = join(dir, "q01.sql");
      writeFileSync(sqlFile, "SELECT 1;\n", "utf8");

      const runner = new FakeRunner([
        { ok: true, command: "status", data: { version: "1.4.0", platform: "windows", permissions: { accessibility: { state: "granted" } } } },
        { ok: true, command: "list-windows", data: [{ id: "w-200", app: "MySQLWorkbench.exe", title: "MySQL Workbench", is_focused: true }] },
        { ok: true, command: "list-windows", data: [{ id: "w-200", app: "MySQLWorkbench.exe", title: "MySQL Workbench", is_focused: true }] },
        { ok: true, command: "focus-window", data: {} },
        { ok: true, command: "list-windows", data: [{ id: "w-200", app: "MySQLWorkbench.exe", title: "MySQL Workbench", is_focused: true }] },
        { ok: true, command: "find", data: { matches: [{ ref_id: "@s0:e1", role: "tab", name: "02_clean_orders", states: ["selected"] }] } },
        { ok: true, command: "press", data: {} },
        { ok: true, command: "wait", data: { window: { id: "w-201" } } },
        { ok: true, command: "find", data: { matches: [{ ref_id: "@s1:e4", role: "textfield", name: "File name:", states: [] }] } },
        { ok: true, command: "set-value", data: {} },
        { ok: true, command: "press", data: {} },
        { ok: true, command: "wait", data: { window: { id: "w-200" } } },
        {
          ok: true,
          command: "find",
          data: {
            matches: [
              { ref_id: "@s2:e1", role: "tab", name: "02_clean_orders", states: ["selected"] },
              { ref_id: "@s2:e2", role: "tab", name: "q01", states: [] },
            ],
          },
        },
      ]);

      const session = new DesktopSession({ runner, platform: new WindowsPlatform() });
      const wb = new WorkbenchAdapter({ session, sleepMs: () => {} });
      const res = wb.captureQueries({
        items: [{ sqlPath: sqlFile, outputPng: join(dir, "01.png") }],
        headed: true,
        gridSettleMs: 0,
      });

      assert.equal(res.ok, false);
      if (!res.ok) {
        assert.equal(res.error.code, "GUARD_FAILED");
      }
      const pressedExecute = runner.calls.some((c) => c.args.includes("ctrl+shift+return"));
      assert.equal(pressedExecute, false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("listWindows parses agent-desktop 1.4 app_name field", () => {
    const runner = new FakeRunner([
      {
        ok: true,
        command: "list-windows",
        data: [{ id: "w-300", app_name: "MySQLWorkbench.exe", title: "MySQL Workbench", is_focused: true }],
      },
    ]);
    const session = new DesktopSession({ runner, platform: new WindowsPlatform() });
    const res = session.listWindows();
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data[0]?.app, "MySQLWorkbench.exe");
    }
  });

  test("resolveAgentDesktopBinary finds local node_modules/.bin shim on Windows Bun installs", () => {
    const resolved = resolveAgentDesktopBinary({});
    assert.match(resolved, /node_modules[\\/]\.bin[\\/]agent-desktop(\.exe|\.cmd)?$/);
  });

  test("captureQueries tolerates a pre-existing tab with the same stem via tab-count diff", () => {
    const dir = mkdtempSync(join(tmpdir(), "wb-dup-tab-"));
    try {
      const sqlFile = join(dir, "q02.sql");
      writeFileSync(sqlFile, "SELECT 2;\n", "utf8");
      const outPng = join(dir, "q02.png");

      const runner = new FakeRunner([
        { ok: true, command: "status", data: { version: "1.4.0", platform: "windows", permissions: { accessibility: { state: "granted" } } } },
        { ok: true, command: "list-windows", data: [{ id: "w-400", app_name: "MySQLWorkbench.exe", title: "MySQL Workbench", is_focused: true }] },
        { ok: true, command: "list-windows", data: [{ id: "w-400", app_name: "MySQLWorkbench.exe", title: "MySQL Workbench", is_focused: true }] },
        { ok: true, command: "focus-window", data: {} },
        { ok: true, command: "list-windows", data: [{ id: "w-400", app_name: "MySQLWorkbench.exe", title: "MySQL Workbench", is_focused: true }] },
        // Baseline tabs before Ctrl+Shift+O already include a pre-existing q02 tab
        { ok: true, command: "find", data: { matches: [{ ref_id: "@s0:e1", role: "tab", name: "q02", states: ["selected"] }] } },
        { ok: true, command: "press", data: {} },
        { ok: true, command: "wait", data: { window: { id: "w-401" } } },
        { ok: true, command: "find", data: { matches: [{ ref_id: "@s1:e4", role: "textfield", name: "File name:", states: [] }] } },
        { ok: true, command: "set-value", data: {} },
        { ok: true, command: "press", data: {} },
        { ok: true, command: "wait", data: { window: { id: "w-400" } } },
        // After opening q02.sql, two q02 tabs exist and the newly opened one is selected
        {
          ok: true,
          command: "find",
          data: {
            matches: [
              { ref_id: "@s2:e1", role: "tab", name: "q02", states: [] },
              { ref_id: "@s2:e2", role: "tab", name: "q02", states: ["selected"] },
            ],
          },
        },
        { ok: true, command: "press", data: {} },
        {
          ok: true,
          command: "find",
          data: {
            matches: [
              { ref_id: "@s3:e1", role: "tab", name: "q02", states: [] },
              { ref_id: "@s3:e2", role: "tab", name: "q02", states: ["selected"] },
            ],
          },
        },
        { ok: true, command: "screenshot", data: { path: outPng } },
        { ok: true, command: "press", data: {} },
        // After Ctrl+W, only the pre-existing q02 tab remains (count back to baseline 1)
        { ok: true, command: "find", data: { matches: [{ ref_id: "@s4:e1", role: "tab", name: "q02", states: ["selected"] }] } },
      ]);

      const session = new DesktopSession({ runner, platform: new WindowsPlatform() });
      const wb = new WorkbenchAdapter({ session, sleepMs: () => {} });
      const res = wb.captureQueries({
        items: [{ sqlPath: sqlFile, outputPng: outPng }],
        headed: true,
        gridSettleMs: 0,
      });

      assert.equal(res.ok, true);
      if (res.ok) {
        assert.deepEqual(res.data.captured, [outPng]);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
