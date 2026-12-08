import { parseArgs, type ParseArgsOptionsConfig } from "node:util";
import pkg from "../../package.json" with { type: "json" };
import { fail, type AppErrorCode, type Result } from "../core/types.ts";

const REPORT_URL = `${pkg.bugs.url}/new?template=bug_report.yml`;
/** Errors caused by the caller's input. These get no report link; the usage text is the fix. */
const CALLER_ERRORS: ReadonlySet<AppErrorCode> = new Set(["INVALID_ARGS"]);

type FlagValues<T extends ParseArgsOptionsConfig> = ReturnType<
  typeof parseArgs<{ options: T; strict: true; allowPositionals: false }>
>["values"];

export interface Command {
  readonly usage: string;
  run(argv: readonly string[]): Result<unknown>;
}

/** Declares a subcommand. Flags are parsed with `node:util` `parseArgs`, so `run` gets typed values. */
export function defineCommand<const T extends ParseArgsOptionsConfig>(spec: {
  readonly usage: string;
  readonly flags: T;
  run(flags: FlagValues<T>): Result<unknown>;
}): Command {
  return {
    usage: spec.usage,
    run(argv) {
      let flags: FlagValues<T>;
      try {
        flags = parseArgs({ args: [...argv], options: spec.flags, strict: true, allowPositionals: false }).values;
      } catch (error) {
        return fail("INVALID_ARGS", error instanceof Error ? error.message : String(error), `Usage: ${spec.usage}`);
      }
      return spec.run(flags);
    },
  };
}

/** Picks the subcommand from argv and returns its result. Pure, so tests call it directly. */
export function runCommand(
  name: string,
  commands: Readonly<Record<string, Command>>,
  argv: readonly string[],
): Result<unknown> {
  const [subcommand, ...rest] = argv;
  const usage = Object.values(commands)
    .map((c) => c.usage)
    .join("\n");
  const command = subcommand === undefined ? undefined : commands[subcommand];
  if (command === undefined) {
    const message = subcommand === undefined || subcommand === "--help" || subcommand === "-h"
      ? `${name}: choose a subcommand.`
      : `${name}: unknown subcommand "${subcommand}".`;
    return fail("INVALID_ARGS", message, `Usage:\n${usage}`);
  }
  let result: Result<unknown>;
  try {
    result = command.run(rest);
  } catch (error) {
    // Keeps the one-JSON-result contract even when a command throws (for example, a missing folder).
    result = fail("RUNNER_ERROR", error instanceof Error ? error.message : String(error));
  }
  if (result.ok || CALLER_ERRORS.has(result.error.code)) return result;
  return { ok: false, error: { ...result.error, report: REPORT_URL } };
}

/** The only place a CLI writes stdout or exits: one JSON result, exit 0 on ok and 1 otherwise. */
export function runCli(name: string, commands: Readonly<Record<string, Command>>): never {
  const result = runCommand(name, commands, process.argv.slice(2));
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.exit(result.ok ? 0 : 1);
}
