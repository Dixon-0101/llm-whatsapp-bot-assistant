import type { AnyMessageContent, WAMessage, WAMessageKey } from "baileys";
import type { MessageSender } from "../../application/ports/message_sender.js";
import type { SentMessage } from "../../application/ports/sent_message.js";
import type { IncomingMessage } from "../../domain/incoming_message.js";
import { MediaKind, type OutgoingMedia } from "../../domain/media_attachment.js";
import type { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { BaileysMessageRefCodec } from "./baileys_message_ref_codec.js";
import type { SocketProvider } from "./socket_provider.js";

/** Envía mensajes (texto, o foto/video con pie) por el socket de Baileys, citando el original si corresponde. */
export class BaileysMessageSender implements MessageSender {
  constructor(
    private readonly sockets: SocketProvider,
    private readonly refs: BaileysMessageRefCodec,
  ) {}

  async send(message: OutgoingMessage): Promise<SentMessage> {
    const options = message.replyTo ? { quoted: toQuoted(message.replyTo) } : undefined;
    if (message.media.length < ALBUM_MIN_ITEMS) {
      return { ref: this.refs.encode(await this.sendOne(message.chatId.value, contentOf(message, message.media[0]), options)) };
    }
    return { ref: this.refs.encode(await this.sendAlbum(message, options)) };
  }

  // Álbum: primero el mensaje que lo anuncia (cuántas fotos y videos) y luego cada archivo enlazado a él.
  private async sendAlbum(message: OutgoingMessage, options: { quoted: WAMessage } | undefined): Promise<WAMessageKey> {
    const chat = message.chatId.value;
    const album = await this.sendOne(chat, { album: {
      expectedImageCount: message.media.filter((media) => media.kind === MediaKind.IMAGE).length,
      expectedVideoCount: message.media.filter((media) => media.kind === MediaKind.VIDEO).length,
    } }, options);
    for (const [index, media] of message.media.entries()) {
      // El pie (nombre y precio) va solo en el primero: repetido en cada foto sobra.
      const content = index === 0 ? contentOf(message, media) : contentOf(message, media, false);
      await this.sendOne(chat, { ...content, albumParentKey: album } as AnyMessageContent);
    }
    return album;
  }

  private async sendOne(chat: string, content: AnyMessageContent, options?: { quoted: WAMessage }): Promise<WAMessageKey> {
    const sent = await this.sockets.getOpenSocket().sendMessage(chat, content, options);
    if (!sent) {
      // Baileys no devolvió el mensaje: no se puede confirmar que salió.
      throw new Error("Baileys returned no message after sending");
    }
    return sent.key;
  }
}

const ALBUM_MIN_ITEMS = 2;

// Para citar, Baileys solo necesita la clave del mensaje original y su contenido (para la vista previa).
function toQuoted(message: IncomingMessage): WAMessage {
  return {
    key: { remoteJid: message.chatId.value, id: message.id, fromMe: false },
    message: { conversation: message.text.value },
  };
}

function contentOf(message: OutgoingMessage, media: OutgoingMedia | undefined, withCaption = true): AnyMessageContent {
  if (!media) {
    return { text: message.text.value };
  }
  const file = Buffer.from(media.data);
  const caption = withCaption ? { caption: message.text.value } : {};
  return media.kind === MediaKind.VIDEO
    ? { video: file, ...caption, mimetype: media.mimeType }
    : { image: file, ...caption, mimetype: media.mimeType };
}
