import { setTimeout as sleep } from "node:timers/promises";
import type { Pacer } from "../../application/ports/pacer.js";

/** Espera siempre el mismo tiempo antes de responder, para no contestar de forma instantánea. */
export class FixedDelayPacer implements Pacer {
  constructor(private readonly delayMs: number) {}

  async waitBeforeReply(): Promise<void> {
    await sleep(this.delayMs);
  }
}
