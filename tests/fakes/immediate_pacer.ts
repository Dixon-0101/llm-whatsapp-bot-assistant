import type { Pacer } from "../../src/application/ports/pacer.js";

/** Pacer sin espera, para que las pruebas no dependan del reloj. */
export class ImmediatePacer implements Pacer {
  async waitBeforeReply(): Promise<void> {}
}
