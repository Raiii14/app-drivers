export type WindowId = string & { readonly __brand: "WindowId" };
export type ElementRef = string & { readonly __brand: "ElementRef" };

export function isWindowId(value: unknown): value is WindowId {
  return typeof value === "string" && /^w-[A-Za-z0-9_-]+$/.test(value);
}

export function isElementRef(value: unknown): value is ElementRef {
  return typeof value === "string" && /^@[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/.test(value);
}

export type AppErrorCode =
  | "ISOLATED_DESKTOP"
  | "MISSING_BINARY"
  | "PERMISSION_DENIED"
  | "WINDOW_NOT_FOUND"
  | "FOCUS_LOST"
  | "GUARD_FAILED"
  | "LOG_QUERY_ERROR"
  | "INVALID_ARGS"
  | "RUNNER_ERROR";

export interface AppError {
  readonly code: AppErrorCode;
  readonly message: string;
  readonly fix?: string;
  /** Where to report the failure if the user thinks app-drivers caused it. Set by `runCli`. */
  readonly report?: string;
}

export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: AppError };

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function fail<T = never>(
  code: AppErrorCode,
  message: string,
  fix?: string,
): Result<T> {
  return fix === undefined
    ? { ok: false, error: { code, message } }
    : { ok: false, error: { code, message, fix } };
}

export interface WindowInfo {
  readonly id: WindowId;
  readonly app: string;
  readonly title: string;
  readonly isFocused: boolean;
  readonly bounds?: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}

export interface ElementMatch {
  readonly refId: ElementRef;
  readonly role: string;
  readonly name: string;
  readonly states: readonly string[];
  readonly value?: string;
}

export type RunnerResponse =
  | { readonly ok: true; readonly command: string; readonly data: unknown }
  | {
      readonly ok: false;
      readonly command: string;
      readonly error: {
        readonly code: string;
        readonly message: string;
        readonly retry?: string;
      };
    };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseRunnerResponse(rawStdout: string, fallbackCommand: string): RunnerResponse {
  const trimmed = rawStdout.trim();
  if (!trimmed) {
    return {
      ok: false,
      command: fallbackCommand,
      error: { code: "EMPTY_STDOUT", message: "agent-desktop returned empty output" },
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      command: fallbackCommand,
      error: { code: "INVALID_JSON", message: `Unparseable JSON from agent-desktop: ${trimmed.slice(0, 160)}` },
    };
  }
  if (!isRecord(parsed) || typeof parsed.ok !== "boolean") {
    return {
      ok: false,
      command: fallbackCommand,
      error: { code: "INVALID_ENVELOPE", message: "JSON output missing boolean ok field" },
    };
  }
  const command = typeof parsed.command === "string" ? parsed.command : fallbackCommand;
  if (parsed.ok) {
    return { ok: true, command, data: parsed.data };
  }
  const errObj = isRecord(parsed.error) ? parsed.error : {};
  const code = typeof errObj.code === "string" ? errObj.code : "UNKNOWN";
  const message = typeof errObj.message === "string" ? errObj.message : "Unknown agent-desktop error";
  const disp = isRecord(errObj.disposition) ? errObj.disposition : undefined;
  const retry = disp && typeof disp.retry === "string" ? disp.retry : undefined;
  return retry === undefined
    ? { ok: false, command, error: { code, message } }
    : { ok: false, command, error: { code, message, retry } };
}
