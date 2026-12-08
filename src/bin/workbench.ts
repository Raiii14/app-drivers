#!/usr/bin/env bun
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildCaptureItems, WorkbenchAdapter } from "../apps/mysql-workbench/index.ts";
import { detectPlatform } from "../core/platform.ts";
import { AgentDesktopRunner } from "../core/runner.ts";
import { DesktopSession } from "../core/session.ts";
import { fail, type Result } from "../core/types.ts";

function emit<T>(result: Result<T>): never {
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.exit(result.ok ? 0 : 1);
}

function getFlag(args: readonly string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function main(argv: readonly string[]): never {
  const [subcommand, ...rest] = argv;
  const session = new DesktopSession({
    runner: new AgentDesktopRunner(),
    platform: detectPlatform(),
  });
  const wb = new WorkbenchAdapter({ session });

  if (!subcommand || subcommand === "--help" || subcommand === "-h") {
    emit(
      fail(
        "INVALID_ARGS",
        "Usage: workbench <preflight | capture-queries --queries-dir <dir> --out-dir <dir> [--headed]>",
      ),
    );
  }

  if (subcommand === "preflight") {
    emit(session.preflight());
  }

  if (subcommand === "capture-queries") {
    const queriesDir = getFlag(rest, "--queries-dir");
    const outDir = getFlag(rest, "--out-dir");
    const headed = rest.includes("--headed");
    if (!queriesDir || !outDir) {
      emit(fail("INVALID_ARGS", "capture-queries requires --queries-dir <dir> and --out-dir <dir>."));
    }
    const absQueries = resolve(queriesDir);
    const sqlFiles = readdirSync(absQueries)
      .filter((f) => f.toLowerCase().endsWith(".sql"))
      .sort()
      .map((f) => join(absQueries, f));
    if (sqlFiles.length === 0) {
      emit(fail("INVALID_ARGS", `No .sql files found in ${absQueries}`));
    }
    const items = buildCaptureItems({ sqlFiles, outDir: resolve(outDir) });
    emit(wb.captureQueries({ items, headed }));
  }

  emit(fail("INVALID_ARGS", `Unknown subcommand: ${subcommand}`));
}

main(process.argv.slice(2));
