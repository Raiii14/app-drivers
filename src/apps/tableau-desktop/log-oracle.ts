import { existsSync, readFileSync } from "node:fs";
import { fail, isRecord, ok, type Result } from "../../core/types.ts";

export interface TableauQueryFailure {
  readonly pid: number;
  readonly timestamp: string;
  readonly code: string;
  readonly message: string;
}

export interface TableauLogSummary {
  readonly logPath: string;
  readonly pid: number | null;
  readonly totalQueries: number;
  readonly passedQueries: number;
  readonly failedQueries: number;
  readonly failures: readonly TableauQueryFailure[];
}

export function parseTableauLogText(
  content: string,
  options: { readonly logPath: string; readonly pid?: number },
): TableauLogSummary {
  const lines = content.split(/\r?\n/);
  const events: Array<{
    readonly pid: number;
    readonly ts: string;
    readonly rk: string;
    readonly msg: string;
    readonly code: string;
  }> = [];

  for (const line of lines) {
    if (!line.includes("end-qp.logical-query")) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isRecord(parsed) || parsed.k !== "end-qp.logical-query") continue;
    const pid = typeof parsed.pid === "number" ? parsed.pid : -1;
    if (options.pid !== undefined && pid !== options.pid) continue;

    const ts = typeof parsed.ts === "string" ? parsed.ts : "";
    const a = isRecord(parsed.a) ? parsed.a : {};
    const rk = typeof a.rk === "string" ? a.rk : "";
    const rv = isRecord(a.rv) ? a.rv : {};
    const msg = typeof rv.msg === "string" ? rv.msg : "";
    const code = typeof rv.e_code === "string" ? rv.e_code : typeof a.e_code === "string" ? a.e_code : "";
    events.push({ pid, ts, rk, msg, code });
  }

  let targetPid: number | null = options.pid ?? null;
  if (targetPid === null && events.length > 0) {
    targetPid = events[events.length - 1]?.pid ?? null;
  }

  const scoped = targetPid === null ? events : events.filter((e) => e.pid === targetPid);
  const failures: TableauQueryFailure[] = [];
  let passed = 0;

  for (const ev of scoped) {
    const isErr =
      ev.rk === "exception" ||
      ev.rk === "error" ||
      ev.msg.length > 0 ||
      /missing field|error|exception/i.test(ev.rk);
    if (isErr) {
      failures.push({
        pid: ev.pid,
        timestamp: ev.ts,
        code: ev.code || ev.rk || "QUERY_ERROR",
        message: ev.msg || `Logical query failed (rk=${ev.rk})`,
      });
    } else {
      passed += 1;
    }
  }

  return {
    logPath: options.logPath,
    pid: targetPid,
    totalQueries: scoped.length,
    passedQueries: passed,
    failedQueries: failures.length,
    failures,
  };
}

export function checkTableauLogFile(params: {
  readonly logPath: string;
  readonly pid?: number;
}): Result<TableauLogSummary> {
  if (!existsSync(params.logPath)) {
    return fail(
      "INVALID_ARGS",
      `Tableau log file not found: ${params.logPath}`,
      "Pass --log <path> pointing to your Tableau Logs/log.txt.",
    );
  }
  const content = readFileSync(params.logPath, "utf8");
  const summary = parseTableauLogText(
    content,
    params.pid === undefined ? { logPath: params.logPath } : { logPath: params.logPath, pid: params.pid },
  );
  if (summary.failedQueries > 0) {
    const first = summary.failures[0];
    return fail(
      "LOG_QUERY_ERROR",
      `${summary.failedQueries}/${summary.totalQueries} Tableau logical queries failed (pid=${summary.pid}). First: ${first?.message ?? "unknown"}`,
      "Stop immediately and inspect Tableau's Data Source relationships instead of editing .twb XML blindly.",
    );
  }
  return ok(summary);
}
