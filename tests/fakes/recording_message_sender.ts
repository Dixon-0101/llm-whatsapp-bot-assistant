import type { MessageSender } from "../../src/application/ports/message_sender.js";
import type { SentMessage } from "../../src/application/ports/sent_message.js";
import { MessageRef } from "../../src/domain/message_ref.js";
import type { OutgoingMessage } from "../../src/domain/outgoing_message.js";

/** Sender falso que guarda lo enviado; cada envío recibe una referencia "sent-1", "sent-2"… */
export class RecordingMessageSender implements MessageSender {
  readonly sent: OutgoingMessage[] = [];

  async send(message: OutgoingMessage): Promise<SentMessage> {
    this.sent.push(message);
    return { ref: new MessageRef(`sent-${this.sent.length}`) };
  }

  textsTo(jid: string): string[] {
    return this.sent.filter((message) => message.chatId.value === jid).map((message) => message.text.value);
  }
}
