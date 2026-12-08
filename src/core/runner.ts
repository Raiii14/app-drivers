import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseRunnerResponse, type RunnerResponse } from "./types.ts";

export interface RunnerAdapter {
  exec(args: readonly string[], options?: { readonly timeoutMs?: number }): RunnerResponse;
}

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Finds the agent-desktop executable without going through a shell.
 * On Windows, npm's `agent-desktop.cmd` wrapper runs through cmd.exe, which splits arguments
 * at spaces and runs anything after `&` as a second command. So on Windows we call the native
 * `.exe` that the agent-desktop package ships, from a local or a global npm install.
 * Elsewhere the package's launcher is a real executable that needs no shell.
 */
export function resolveAgentDesktopBinary(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): string {
  const override = env.AGENT_DESKTOP_BIN?.trim();
  if (override) return override;

  if (platform === "win32") {
    const exe = join("node_modules", "agent-desktop", "bin", `agent-desktop-win32-${arch}.exe`);
    const pathDirs = (env.PATH ?? env.Path ?? "").split(";").filter(Boolean);
    const found = [PACKAGE_ROOT, ...pathDirs].map((dir) => join(dir, exe)).find((p) => existsSync(p));
    return found ?? "agent-desktop.exe";
  }

  const local = join(PACKAGE_ROOT, "node_modules", ".bin", "agent-desktop");
  return existsSync(local) ? local : "agent-desktop";
}

export class AgentDesktopRunner implements RunnerAdapter {
  private readonly binary: string;

  constructor(binary?: string) {
    this.binary = binary ?? resolveAgentDesktopBinary();
  }

  exec(args: readonly string[], options?: { readonly timeoutMs?: number }): RunnerResponse {
    const command = args[0] ?? "unknown";
    const result = spawnSync(this.binary, [...args], {
      encoding: "utf8",
      timeout: options?.timeoutMs ?? 30_000,
      windowsHide: true,
      shell: false,
    });

    if (result.error) {
      const errCode = "code" in result.error && result.error.code === "ENOENT" ? "ENOENT" : "SPAWN_ERROR";
      return {
        ok: false,
        command,
        error: { code: errCode, message: result.error.message },
      };
    }

    const stdout = result.stdout ?? "";
    if (stdout.trim().length > 0) {
      return parseRunnerResponse(stdout, command);
    }

    const stderr = (result.stderr ?? "").trim();
    return {
      ok: false,
      command,
      error: {
        code: `EXIT_${result.status ?? "NULL"}`,
        message: stderr || `agent-desktop exited with status ${result.status ?? "unknown"}`,
      },
    };
  }
}
