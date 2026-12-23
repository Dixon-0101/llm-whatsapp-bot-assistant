import type { ChatId } from "./chat_id.js";
import type { IncomingMessage } from "./incoming_message.js";
import type { OutgoingMedia } from "./media_attachment.js";
import type { MessageText } from "./message_text.js";

/**
 * Mensaje que el bot va a enviar a un chat; puede ir citando el mensaje al que responde. Con `media` son fotos o
 * videos y el texto va como pie del primero; con dos o más, salen juntos en un álbum.
 */
export class OutgoingMessage {
  constructor(
    readonly chatId: ChatId,
    readonly text: MessageText,
    readonly replyTo: IncomingMessage | null = null,
    readonly media: readonly OutgoingMedia[] = [],
  ) {}

  /** El mismo mensaje, pero enviado como respuesta citada a `message`. */
  quoting(message: IncomingMessage): OutgoingMessage {
    return new OutgoingMessage(this.chatId, this.text, message, this.media);
  }
}
