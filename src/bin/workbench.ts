#!/usr/bin/env bun
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildCaptureItems, WorkbenchAdapter } from "../apps/mysql-workbench/index.ts";
import { detectOs } from "../core/platform.ts";
import { AgentDesktopRunner } from "../core/runner.ts";
import { DesktopSession } from "../core/session.ts";
import { fail } from "../core/types.ts";
import { defineCommand, runCli } from "./cli.ts";

const session = new DesktopSession({ runner: new AgentDesktopRunner(), os: detectOs() });
const workbench = new WorkbenchAdapter({ session });

runCli("workbench", {
  preflight: defineCommand({
    usage: "workbench preflight",
    flags: {},
    run: () => session.preflight(),
  }),
  "capture-queries": defineCommand({
    usage: "workbench capture-queries --queries-dir <dir> --out-dir <dir> [--headed]",
    flags: {
      "queries-dir": { type: "string" },
      "out-dir": { type: "string" },
      headed: { type: "boolean", default: false },
    },
    run(flags) {
      const queriesDir = flags["queries-dir"];
      const outDir = flags["out-dir"];
      if (queriesDir === undefined || outDir === undefined) {
        return fail("INVALID_ARGS", "capture-queries requires --queries-dir <dir> and --out-dir <dir>.");
      }
      const absQueries = resolve(queriesDir);
      if (!existsSync(absQueries)) {
        return fail("INVALID_ARGS", `--queries-dir does not exist: ${absQueries}`);
      }
      const sqlFiles = readdirSync(absQueries)
        .filter((f) => f.toLowerCase().endsWith(".sql"))
        .sort()
        .map((f) => join(absQueries, f));
      if (sqlFiles.length === 0) {
        return fail("INVALID_ARGS", `No .sql files found in ${absQueries}.`);
      }
      const items = buildCaptureItems({ sqlFiles, outDir: resolve(outDir) });
      return workbench.captureQueries({ items, headed: flags.headed });
    },
  }),
});
