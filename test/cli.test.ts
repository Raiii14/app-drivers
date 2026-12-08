import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { defineCommand, runCommand } from "../src/bin/cli.ts";
import { fail, ok } from "../src/core/types.ts";

const commands = {
  greet: defineCommand({
    usage: "demo greet --name <name>",
    flags: { name: { type: "string" } },
    run: ({ name }) => (name === undefined ? fail("INVALID_ARGS", "missing --name") : ok(`hi ${name}`)),
  }),
  crash: defineCommand({
    usage: "demo crash",
    flags: {},
    run: () => {
      throw new Error("ENOENT: no such file or directory");
    },
  }),
};

describe("CLI runner", () => {
  test("passes typed flags to the command", () => {
    assert.deepEqual(runCommand("demo", commands, ["greet", "--name", "Ada"]), ok("hi Ada"));
  });

  test("returns INVALID_ARGS with usage for an unknown flag", () => {
    const res = runCommand("demo", commands, ["greet", "--nmae", "Ada"]);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, "INVALID_ARGS");
      assert.match(res.error.fix ?? "", /demo greet --name/);
    }
  });

  test("lists every subcommand when none or an unknown one is given", () => {
    for (const argv of [[], ["--help"], ["nope"]]) {
      const res = runCommand("demo", commands, argv);
      assert.equal(res.ok, false);
      if (!res.ok) assert.match(res.error.fix ?? "", /demo greet[\s\S]*demo crash/);
    }
  });

  test("turns a thrown error into a JSON result with a bug-report link", () => {
    const res = runCommand("demo", commands, ["crash"]);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, "RUNNER_ERROR");
      assert.equal(res.error.report, "https://github.com/Raiii14/app-drivers/issues/new?template=bug_report.yml");
    }
  });

  test("gives no report link when the caller's input is wrong", () => {
    const res = runCommand("demo", commands, ["greet"]);
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.error.report, undefined);
  });
});
