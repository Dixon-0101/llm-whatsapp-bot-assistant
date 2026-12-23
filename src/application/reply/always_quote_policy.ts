import type { QuotePolicy } from "./quote_policy.js";

/** Cita siempre el mensaje al que responde. */
export class AlwaysQuotePolicy implements QuotePolicy {
  async shouldQuote(): Promise<boolean> {
    return true;
  }
}
