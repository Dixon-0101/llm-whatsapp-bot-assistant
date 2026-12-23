import type { IncomingMessage } from "../../domain/incoming_message.js";
import { MessageText } from "../../domain/message_text.js";
import { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { VoiceNoteProblem } from "../../domain/voice_note_problem.js";
import type { ReplyBuilder } from "./reply_builder.js";

/**
 * Decorador: si el mensaje era una nota de voz que no se pudo usar, responde con un texto fijo que pide
 * repetirla o escribirla (sin gastar en el modelo). Si no, delega.
 */
export class VoiceNoteProblemReplyBuilder implements ReplyBuilder {
  constructor(
    private readonly inner: ReplyBuilder,
    private readonly texts: Readonly<Record<VoiceNoteProblem, string>>,
  ) {}

  async buildReply(message: IncomingMessage): Promise<OutgoingMessage> {
    if (!message.voiceNoteProblem) {
      return this.inner.buildReply(message);
    }
    return new OutgoingMessage(message.chatId, MessageText.from(this.texts[message.voiceNoteProblem]));
  }
}
