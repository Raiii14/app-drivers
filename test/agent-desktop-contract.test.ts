// Contract tests: real agent-desktop output (recorded, names anonymized) through our real parser.
// When agent-desktop changes its JSON, record new fixtures in a new folder and these tests show what broke.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { DesktopSession } from "../src/core/session.ts";
import { parseRunnerResponse } from "../src/core/types.ts";
import { FakeRunner } from "./fake-runner.ts";

const fixtures = join(import.meta.dirname, "fixtures", "agent-desktop-1.4.0-windows");
const recorded = (command: string) =>
  parseRunnerResponse(readFileSync(join(fixtures, `${command}.json`), "utf8"), command);

describe("agent-desktop 1.4.0 contract (Windows)", () => {
  test("preflight reads version and platform from real status output", () => {
    const session = new DesktopSession({ runner: new FakeRunner([recorded("status"), recorded("list-windows")]), os: "windows" });
    const res = session.preflight();
    assert.deepEqual(res, { ok: true, data: { platform: "windows", version: "1.4.0", windowCount: 1 } });
  });

  test("listWindows reads app_name, title, focus and bounds from real output", () => {
    const session = new DesktopSession({ runner: new FakeRunner([recorded("list-windows")]), os: "windows" });
    const res = session.listWindows();
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.data[0], {
        id: "w-100",
        app: "MySQLWorkbench.exe",
        title: "MySQL Workbench",
        isFocused: true,
        bounds: { x: 4, y: 12, width: 1912, height: 1064 },
      });
    }
  });
});
