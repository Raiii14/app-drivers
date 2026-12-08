export type OsKind = "windows" | "macos" | "linux";

export function detectOs(nodePlatform: NodeJS.Platform = process.platform): OsKind {
  if (nodePlatform === "win32") return "windows";
  if (nodePlatform === "darwin") return "macos";
  return "linux";
}

/** Replaces `<mod>` in a shortcut such as `<mod>+o` with the OS's main modifier key. */
export function resolveShortcut(os: OsKind, keys: string): string {
  return keys.replaceAll("<mod>", os === "macos" ? "cmd" : "ctrl");
}
