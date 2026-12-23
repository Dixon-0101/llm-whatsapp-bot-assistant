import type { QuotePolicy } from "./quote_policy.js";

/** Nunca cita: respuestas normales. */
export class NeverQuotePolicy implements QuotePolicy {
  async shouldQuote(): Promise<boolean> {
    return false;
  }
}
