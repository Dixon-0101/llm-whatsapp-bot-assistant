import type { OutgoingMessage } from "../../domain/outgoing_message.js";
import { describeError } from "../errors/describe_error.js";
import type { Logger } from "../ports/logger.js";
import type { MessageLog } from "../ports/message_log.js";
import type { MessageSender } from "../ports/message_sender.js";
import type { SentMessage } from "../ports/sent_message.js";

/**
 * Decorador: envía con el sender real y guarda en el historial lo que salió.
 * Si el historial falla, el mensaje ya salió: se registra el fallo pero no se trata como envío fallido.
 */
export class LoggingMessageSender implements MessageSender {
  constructor(
    private readonly inner: MessageSender,
    private readonly history: MessageLog,
    private readonly logger: Logger,
  ) {}

  async send(message: OutgoingMessage): Promise<SentMessage> {
    const sent = await this.inner.send(message);
    try {
      await this.history.recordOutbound(message, sent);
    } catch (error) {
      this.logger.error("Could not record outbound message", { error: describeError(error) });
    }
    return sent;
  }

}
