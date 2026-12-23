import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { ChatTurn } from "../agent/chat_turn.js";

/** Mensajes recientes de un chat, para que la asistente recuerde de qué se venía hablando. */
export interface ConversationHistory {
  /** Últimos `limit` mensajes del chat desde `since`, en orden, sin incluir `message`. */
  recentTurns(message: IncomingMessage, limit: number, since: Date): Promise<ChatTurn[]>;
  /** true si la misma persona escribió otro mensaje después de `message`. */
  hasNewerInbound(message: IncomingMessage): Promise<boolean>;
}
