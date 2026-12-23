import { proto } from "baileys";
import type { ChatPinner } from "../../application/ports/chat_pinner.js";
import type { MessageRef } from "../../domain/message_ref.js";
import type { BaileysMessageRefCodec } from "./baileys_message_ref_codec.js";
import type { SocketProvider } from "./socket_provider.js";

// 30 días: el máximo que permite WhatsApp (las opciones son 24 h, 7 días o 30 días). Antes de que venza se
// vuelve a fijar.
const PIN_DURATION_SECONDS = 2_592_000;

/** Fija y desfija mensajes para todos los participantes del chat. */
export class BaileysChatPinner implements ChatPinner {
  constructor(
    private readonly sockets: SocketProvider,
    private readonly refs: BaileysMessageRefCodec,
  ) {}

  async pin(message: MessageRef): Promise<void> {
    const key = this.refs.decode(message);
    await this.sockets.getOpenSocket().sendMessage(key.remoteJid, {
      pin: key,
      type: proto.PinInChat.Type.PIN_FOR_ALL,
      time: PIN_DURATION_SECONDS,
    });
  }

  async unpin(message: MessageRef): Promise<void> {
    const key = this.refs.decode(message);
    await this.sockets.getOpenSocket().sendMessage(key.remoteJid, {
      pin: key,
      type: proto.PinInChat.Type.UNPIN_FOR_ALL,
    });
  }
}
