import { existsSync } from "node:fs";
import { checkTableauLogFile, type TableauLogSummary } from "../../core/log-oracle.ts";
import type { PlatformAdapter } from "../../core/platform.ts";
import { fail, type Result } from "../../core/types.ts";

export class TableauAdapter {
  private readonly platform: PlatformAdapter;

  constructor(deps: { readonly platform: PlatformAdapter }) {
    this.platform = deps.platform;
  }

  findDefaultLogPath(): Result<string> {
    for (const candidate of this.platform.defaultTableauLogPaths()) {
      if (existsSync(candidate)) {
        return { ok: true, data: candidate };
      }
    }
    return fail(
      "INVALID_ARGS",
      "Could not find Tableau Logs/log.txt in default platform locations.",
      "Pass --log <path-to-log.txt> explicitly.",
    );
  }

  checkLog(params?: { readonly logPath?: string; readonly pid?: number }): Result<TableauLogSummary> {
    let resolvedPath = params?.logPath;
    if (!resolvedPath) {
      const found = this.findDefaultLogPath();
      if (!found.ok) return found;
      resolvedPath = found.data;
    }
    return checkTableauLogFile(
      params?.pid === undefined ? { logPath: resolvedPath } : { logPath: resolvedPath, pid: params.pid },
    );
  }
}
