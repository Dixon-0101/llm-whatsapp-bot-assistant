import type { ChatActivity } from "../../application/ports/chat_activity.js";
import type { ChatId } from "../../domain/chat_id.js";
import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { SocketProvider } from "./socket_provider.js";

/**
 * Visto y «escribiendo…» con Baileys. El visto respeta la privacidad del teléfono del bot: si tiene las
 * confirmaciones de lectura apagadas, Baileys manda un visto que solo ve el propio bot.
 */
export class BaileysChatActivity implements ChatActivity {
  constructor(private readonly sockets: SocketProvider) {}

  async markRead(message: IncomingMessage): Promise<void> {
    await this.sockets.getOpenSocket().readMessages([{ remoteJid: message.chatId.value, id: message.id, fromMe: false }]);
  }

  async showTyping(chatId: ChatId): Promise<void> {
    await this.sockets.getOpenSocket().sendPresenceUpdate("composing", chatId.value);
  }

  async stopTyping(chatId: ChatId): Promise<void> {
    await this.sockets.getOpenSocket().sendPresenceUpdate("paused", chatId.value);
  }
}
