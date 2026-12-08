import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseTableauLogText } from "../src/apps/tableau-desktop/log-oracle.ts";

describe("Tableau JSONL log oracle", () => {
  test("reports failure on replayed 1B885FB3 Logical Query missing field error", () => {
    const sample = [
      JSON.stringify({ ts: "2026-12-08T13:10:00Z", pid: 4200, k: "end-qp.logical-query", a: { rk: "ok", rv: {} } }),
      JSON.stringify({
        ts: "2026-12-08T13:10:01Z",
        pid: 4200,
        k: "end-qp.logical-query",
        a: {
          rk: "exception",
          rv: { e_code: "1B885FB3", msg: "Logical Query missing field [DepartmentKey] from relationOp [FactLabTests#csv]" },
        },
      }),
    ].join("\n");

    const summary = parseTableauLogText(sample, { logPath: "mock/log.txt" });
    assert.equal(summary.pid, 4200);
    assert.equal(summary.totalQueries, 2);
    assert.equal(summary.passedQueries, 1);
    assert.equal(summary.failedQueries, 1);
    assert.equal(summary.failures[0]?.code, "1B885FB3");
  });

  test("scopes to latest PID when multiple Tableau runs exist in log.txt", () => {
    const sample = [
      JSON.stringify({ ts: "2026-12-08T13:00:00Z", pid: 1001, k: "end-qp.logical-query", a: { rk: "exception", rv: { msg: "old error" } } }),
      JSON.stringify({ ts: "2026-12-08T13:55:00Z", pid: 13364, k: "end-qp.logical-query", a: { rk: "ok", rv: {} } }),
      JSON.stringify({ ts: "2026-12-08T13:55:01Z", pid: 13364, k: "end-qp.logical-query", a: { rk: "ok", rv: {} } }),
    ].join("\n");

    const summary = parseTableauLogText(sample, { logPath: "mock/log.txt" });
    assert.equal(summary.pid, 13364);
    assert.equal(summary.totalQueries, 2);
    assert.equal(summary.passedQueries, 2);
    assert.equal(summary.failedQueries, 0);
  });
});
