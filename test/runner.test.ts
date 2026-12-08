import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { AgentDesktopRunner, resolveAgentDesktopBinary } from "../src/core/runner.ts";

// Arguments a real run sends: a dialog label with a space, a Windows path, quotes, and shell metacharacters.
const trickyArgs = ["File name:", String.raw`C:\My Docs\q 01.sql`, 'say "hi"', "100%", "a&echo INJECTED", "b|c"];

/** Runs the current Bun or Node binary as a stand-in agent-desktop that echoes the arguments it received. */
function echoArgs(args: readonly string[]) {
  const script = "console.log(JSON.stringify({ ok: true, command: 'echo', data: process.argv.slice(1) }))";
  return new AgentDesktopRunner(process.execPath).exec(["-e", script, ...args]);
}

describe("AgentDesktopRunner", () => {
  test("passes every argument through unchanged, with no shell", () => {
    const res = echoArgs(trickyArgs);
    assert.equal(res.ok, true);
    if (res.ok) assert.deepEqual(res.data, trickyArgs);
  });

  test("finds the local agent-desktop install", () => {
    const expected =
      process.platform === "win32"
        ? `agent-desktop-win32-${process.arch}.exe`
        : join("node_modules", ".bin", "agent-desktop");
    assert.ok(resolveAgentDesktopBinary({}).endsWith(expected), resolveAgentDesktopBinary({}));
  });

  test("on Windows, uses the native .exe from a global npm install instead of npm's .cmd wrapper", () => {
    const prefix = mkdtempSync(join(tmpdir(), "npm-global-"));
    try {
      writeFileSync(join(prefix, "agent-desktop.cmd"), "@echo off\r\n");
      const exeDir = join(prefix, "node_modules", "agent-desktop", "bin");
      const exe = join(exeDir, "agent-desktop-win32-x64.exe");
      mkdirSync(exeDir, { recursive: true });
      writeFileSync(exe, "");
      const resolved = resolveAgentDesktopBinary({ PATH: `C:\\nowhere;${prefix}` }, "win32", "x64");
      // The repo's own local install wins when it exists; otherwise the global .exe is used. Never the .cmd.
      assert.doesNotMatch(resolved, /\.cmd$/i);
      assert.match(resolved, /agent-desktop-win32-x64\.exe$/);
    } finally {
      rmSync(prefix, { recursive: true, force: true });
    }
  });
});
