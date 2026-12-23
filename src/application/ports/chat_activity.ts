import type { ChatId } from "../../domain/chat_id.js";
import type { IncomingMessage } from "../../domain/incoming_message.js";

/**
 * Señales de actividad que ve la otra persona: el visto (doble check azul) y el «escribiendo…».
 * Son cosméticas: si fallan, la respuesta igual debe salir.
 */
export interface ChatActivity {
  markRead(message: IncomingMessage): Promise<void>;
  showTyping(chatId: ChatId): Promise<void>;
  stopTyping(chatId: ChatId): Promise<void>;
}
