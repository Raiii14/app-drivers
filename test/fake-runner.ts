import type { RunnerAdapter } from "../src/core/runner.ts";
import type { RunnerResponse } from "../src/core/types.ts";

export interface RecordedCall {
  readonly args: readonly string[];
}

/**
 * Stands in for the agent-desktop CLI. Each call gets the next scripted reply, in order.
 * A call whose command differs from the reply's `command` throws, so a refactor that
 * reorders or drops agent-desktop calls fails the test instead of passing on the wrong reply.
 */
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
      throw new Error(`FakeRunner: no scripted reply left for "${args.join(" ")}".`);
    }
    if (args[0] !== next.command) {
      throw new Error(`FakeRunner: expected a "${next.command}" call, got "${args.join(" ")}".`);
    }
    return next;
  }

  /** Calls of one agent-desktop command, for checking the flags they were sent with. */
  callsOf(command: string): readonly RecordedCall[] {
    return this.calls.filter((c) => c.args[0] === command);
  }
}
