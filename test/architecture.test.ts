// Structure checks. Each failure message names the fix, so an agent can act on it without reading docs.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const tsFiles = (dir: string): string[] =>
  readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".ts"))
    .map((f) => join(dir, f).replaceAll("\\", "/"));

const appDirs = readdirSync(join(root, "src/apps"));
const binFiles = readdirSync(join(root, "src/bin")).filter((f) => f.endsWith(".ts") && f !== "cli.ts");
// Words too generic to identify an app. Add one here, with a reason, only when a new app's folder name collides.
const GENERIC_WORDS = new Set([
  "desktop", // part of the core dependency name agent-desktop
]);
const appWords = new Set(appDirs.flatMap((d) => d.split("-")).filter((w) => !GENERIC_WORDS.has(w)));

/** Splits code into lowercase words, including camelCase parts: "MySQLWorkbench" -> my, sql, workbench. */
const words = (text: string) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/);

describe("architecture", () => {
  test("src/core knows nothing about specific apps", () => {
    for (const file of tsFiles("src/core")) {
      const text = read(file);
      assert.doesNotMatch(text, /from "\.\.\/apps\//, `${file} imports from src/apps. Core must not depend on an app.`);
      const found = words(text).find((w) => appWords.has(w));
      assert.equal(
        found,
        undefined,
        `${file} mentions "${found}". Move app names, paths, and parsers into src/apps/<app>/ and key per-OS values by OsKind there.`,
      );
    }
  });

  test("only src/core/runner.ts starts processes", () => {
    for (const file of tsFiles("src").filter((f) => f !== "src/core/runner.ts")) {
      assert.doesNotMatch(
        read(file),
        /["'](node:)?child_process["']/,
        `${file} imports child_process. Call agent-desktop through DesktopSession (src/core/session.ts) so FakeRunner tests cover it.`,
      );
    }
  });

  test("source has no machine-specific absolute paths", () => {
    for (const file of tsFiles("src")) {
      assert.doesNotMatch(
        read(file),
        /["'`][A-Za-z]:\\|["'`]\/(Users|home)\//,
        `${file} hard-codes an absolute path. Build it from os.homedir() or take it as a flag.`,
      );
    }
  });

  test("every CLI goes through src/bin/cli.ts", () => {
    for (const bin of binFiles) {
      const text = read(`src/bin/${bin}`);
      assert.match(text, /from "\.\/cli\.ts"/, `src/bin/${bin} must call runCli from src/bin/cli.ts.`);
      assert.doesNotMatch(
        text,
        /process\.(exit|stdout)/,
        `src/bin/${bin} writes output itself. Return a Result from defineCommand and let runCli print it.`,
      );
    }
  });

  test("package.json exposes every CLI", () => {
    const pkg = JSON.parse(read("package.json")) as { bin: Record<string, string>; scripts: Record<string, string> };
    for (const bin of binFiles) {
      const name = bin.replace(/\.ts$/, "");
      assert.equal(pkg.bin[name], `./src/bin/${bin}`, `Add "${name}": "./src/bin/${bin}" to package.json "bin".`);
      assert.equal(pkg.scripts[name], `bun run src/bin/${bin}`, `Add "${name}": "bun run src/bin/${bin}" to package.json "scripts".`);
    }
  });
});
