import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { MessageText } from "../../domain/message_text.js";
import { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { ReplyStrategy } from "./reply_strategy.js";

/** Responde siempre con el mismo texto (saludo, ayuda, respuesta por defecto). */
export class TemplateReply implements ReplyStrategy {
  constructor(private readonly text: MessageText) {}

  buildReply(message: IncomingMessage): OutgoingMessage {
    return new OutgoingMessage(message.chatId, this.text);
  }
}
