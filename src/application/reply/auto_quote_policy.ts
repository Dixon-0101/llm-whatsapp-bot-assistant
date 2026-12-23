import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { ConversationHistory } from "../ports/conversation_history.js";
import type { QuotePolicy } from "./quote_policy.js";

/**
 * Cita solo cuando aclara algo: si la persona ya mandó otro mensaje (la respuesta ya no es al último),
 * o si ella misma respondió citando (se sigue el hilo). En un chat uno a uno, citar siempre se ve forzado.
 */
export class AutoQuotePolicy implements QuotePolicy {
  constructor(private readonly history: ConversationHistory) {}

  async shouldQuote(message: IncomingMessage): Promise<boolean> {
    if (message.isReply) {
      return true;
    }
    return this.history.hasNewerInbound(message);
  }
}
