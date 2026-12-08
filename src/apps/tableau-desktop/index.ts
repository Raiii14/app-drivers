import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { OsKind } from "../../core/platform.ts";
import { fail, type Result } from "../../core/types.ts";
import { checkTableauLogFile, type TableauLogSummary } from "./log-oracle.ts";

const REPOSITORY_LOG = join("Documents", "My Tableau Repository", "Logs", "log.txt");

/** Tableau Desktop has no Linux build, so Linux has no default log path. */
const DEFAULT_LOG_PATHS = {
  windows: [REPOSITORY_LOG],
  macos: [REPOSITORY_LOG],
  linux: [],
} as const satisfies Record<OsKind, readonly string[]>;

export class TableauAdapter {
  private readonly os: OsKind;
  private readonly home: string;

  constructor(deps: { readonly os: OsKind; readonly home?: string }) {
    this.os = deps.os;
    this.home = deps.home ?? homedir();
  }

  findDefaultLogPath(): Result<string> {
    const candidates = DEFAULT_LOG_PATHS[this.os].map((rel) => join(this.home, rel));
    const found = candidates.find((path) => existsSync(path));
    if (found !== undefined) return { ok: true, data: found };
    return fail(
      "INVALID_ARGS",
      `Could not find Tableau's log.txt. Looked in: ${candidates.join(", ") || "(none on this OS)"}.`,
      "Pass --log <path-to-log.txt> explicitly.",
    );
  }

  checkLog(params: { readonly logPath?: string | undefined; readonly pid?: number | undefined }): Result<TableauLogSummary> {
    let logPath = params.logPath;
    if (logPath === undefined) {
      const found = this.findDefaultLogPath();
      if (!found.ok) return found;
      logPath = found.data;
    }
    return checkTableauLogFile(params.pid === undefined ? { logPath } : { logPath, pid: params.pid });
  }
}
