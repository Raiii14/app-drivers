#!/usr/bin/env bun
import { TableauAdapter } from "../apps/tableau-desktop/index.ts";
import { detectOs } from "../core/platform.ts";
import { fail } from "../core/types.ts";
import { defineCommand, runCli } from "./cli.ts";

const tableau = new TableauAdapter({ os: detectOs() });

runCli("tableau", {
  "check-log": defineCommand({
    usage: "tableau check-log [--log <path>] [--pid <number>]",
    flags: { log: { type: "string" }, pid: { type: "string" } },
    run({ log, pid }) {
      const pidNumber = pid === undefined ? undefined : Number(pid);
      if (pidNumber !== undefined && !Number.isInteger(pidNumber)) {
        return fail("INVALID_ARGS", `--pid must be a whole number, got "${pid}".`);
      }
      return tableau.checkLog({ logPath: log, pid: pidNumber });
    },
  }),
});
