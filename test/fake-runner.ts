import type { RunnerAdapter } from "../src/core/runner.ts";
import type { RunnerResponse } from "../src/core/types.ts";

export interface RecordedCall {
  readonly args: readonly string[];
}

export class FakeRunner implements RunnerAdapter {
  readonly calls: RecordedCall[] = [];
  private readonly queue: RunnerResponse[];

  constructor(responses: readonly RunnerResponse[]) {
    this.queue = [...responses];
  }

  exec(args: readonly string[]): RunnerResponse {
    this.calls.push({ args: [...args] });
    const next = this.queue.shift();
    if (!next) {
      return {
        ok: false,
        command: args[0] ?? "unknown",
        error: { code: "FAKE_EXHAUSTED", message: `No scripted response left for: ${args.join(" ")}` },
      };
    }
    return next;
  }
}
