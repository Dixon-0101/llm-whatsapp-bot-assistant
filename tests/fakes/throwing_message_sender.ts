import type { MessageSender } from "../../src/application/ports/message_sender.js";
import type { SentMessage } from "../../src/application/ports/sent_message.js";

/** Sender falso que siempre falla con el error indicado. */
export class ThrowingMessageSender implements MessageSender {
  constructor(private readonly error: Error) {}

  async send(): Promise<SentMessage> {
    throw this.error;
  }
}
