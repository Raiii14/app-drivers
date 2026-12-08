import { homedir } from "node:os";
import { join } from "node:path";

export type OsKind = "windows" | "macos" | "linux";

export interface PlatformAdapter {
  readonly os: OsKind;
  readonly primaryMod: "ctrl" | "cmd";
  readonly workbenchAppName: string;
  readonly tableauAppName: string;
  shortcut(keys: string): string;
  defaultTableauLogPaths(): readonly string[];
}

export class WindowsPlatform implements PlatformAdapter {
  readonly os = "windows" as const;
  readonly primaryMod = "ctrl" as const;
  readonly workbenchAppName = "MySQLWorkbench.exe";
  readonly tableauAppName = "tableau.exe";

  shortcut(keys: string): string {
    return keys.replaceAll("<mod>", this.primaryMod);
  }

  defaultTableauLogPaths(): readonly string[] {
    return [
      "D:\\Documents\\tableau\\Logs\\log.txt",
      join(homedir(), "Documents", "My Tableau Repository", "Logs", "log.txt"),
    ];
  }
}

export class MacPlatform implements PlatformAdapter {
  readonly os = "macos" as const;
  readonly primaryMod = "cmd" as const;
  readonly workbenchAppName = "MySQLWorkbench";
  readonly tableauAppName = "Tableau Desktop";

  shortcut(keys: string): string {
    return keys.replaceAll("<mod>", this.primaryMod);
  }

  defaultTableauLogPaths(): readonly string[] {
    return [join(homedir(), "Documents", "My Tableau Repository", "Logs", "log.txt")];
  }
}

export class LinuxPlatform implements PlatformAdapter {
  readonly os = "linux" as const;
  readonly primaryMod = "ctrl" as const;
  readonly workbenchAppName = "mysql-workbench";
  readonly tableauAppName = "tableau";

  shortcut(keys: string): string {
    return keys.replaceAll("<mod>", this.primaryMod);
  }

  defaultTableauLogPaths(): readonly string[] {
    return [join(homedir(), "Documents", "My Tableau Repository", "Logs", "log.txt")];
  }
}

export function detectPlatform(nodePlatform: NodeJS.Platform = process.platform): PlatformAdapter {
  if (nodePlatform === "win32") return new WindowsPlatform();
  if (nodePlatform === "darwin") return new MacPlatform();
  return new LinuxPlatform();
}
