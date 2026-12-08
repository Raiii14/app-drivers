import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseRunnerResponse, type RunnerResponse } from "./types.ts";

export interface RunnerAdapter {
  exec(args: readonly string[], options?: { readonly timeoutMs?: number }): RunnerResponse;
}

export function resolveAgentDesktopBinary(env: NodeJS.ProcessEnv = process.env): string {
  const override = env.AGENT_DESKTOP_BIN?.trim();
  if (override) {
    return override;
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const pkgRoot = resolve(here, "..", "..");
  const candidates =
    process.platform === "win32"
      ? ["agent-desktop.exe", "agent-desktop.cmd"]
      : ["agent-desktop"];
  for (const binName of candidates) {
    const localBin = join(pkgRoot, "node_modules", ".bin", binName);
    if (existsSync(localBin)) {
      return localBin;
    }
  }

  return "agent-desktop";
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
      shell: process.platform === "win32" && this.binary.endsWith(".cmd"),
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
