import type { IncomingMessage } from "../../domain/incoming_message.js";

/** Decide si la respuesta a un mensaje debe ir citándolo (patrón Strategy). */
export interface QuotePolicy {
  shouldQuote(message: IncomingMessage): Promise<boolean>;
}
