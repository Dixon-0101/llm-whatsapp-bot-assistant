import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { QuotePolicy } from "./quote_policy.js";
import type { ReplyBuilder } from "./reply_builder.js";

/**
 * Decorador: arma la respuesta con el builder real y, si la política lo indica, la envía citando el
 * mensaje original. Se decide después de armarla, cuando ya se sabe si llegaron mensajes nuevos.
 */
export class QuotingReplyBuilder implements ReplyBuilder {
  constructor(
    private readonly inner: ReplyBuilder,
    private readonly policy: QuotePolicy,
  ) {}

  async buildReply(message: IncomingMessage): Promise<OutgoingMessage> {
    const reply = await this.inner.buildReply(message);
    return (await this.policy.shouldQuote(message)) ? reply.quoting(message) : reply;
  }
}
