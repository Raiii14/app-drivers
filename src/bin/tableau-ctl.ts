#!/usr/bin/env bun
import { TableauAdapter } from "../apps/tableau-desktop/index.ts";
import { detectPlatform } from "../core/platform.ts";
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
  const tableau = new TableauAdapter({ platform: detectPlatform() });

  if (!subcommand || subcommand === "--help" || subcommand === "-h") {
    emit(fail("INVALID_ARGS", "Usage: tableau-ctl check-log [--log <path>] [--pid <number>]"));
  }

  if (subcommand === "check-log") {
    const logPath = getFlag(rest, "--log");
    const pidRaw = getFlag(rest, "--pid");
    let pid: number | undefined;
    if (pidRaw !== undefined) {
      pid = Number.parseInt(pidRaw, 10);
      if (!Number.isFinite(pid)) {
        emit(fail("INVALID_ARGS", `Invalid --pid value: ${pidRaw}`));
      }
    }
    const opts: { logPath?: string; pid?: number } = {};
    if (logPath !== undefined) opts.logPath = logPath;
    if (pid !== undefined) opts.pid = pid;
    emit(tableau.checkLog(opts));
  }

  emit(fail("INVALID_ARGS", `Unknown subcommand: ${subcommand}`));
}

main(process.argv.slice(2));
