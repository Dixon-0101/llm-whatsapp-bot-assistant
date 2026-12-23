import type { ChatTurn } from "../../src/application/agent/chat_turn.js";
import type { ConversationHistory } from "../../src/application/ports/conversation_history.js";

/** Historial falso con turnos fijos; se puede indicar si hay mensajes más nuevos. */
export class FakeConversationHistory implements ConversationHistory {
  constructor(
    private readonly turns: ChatTurn[] = [],
    public newerInbound = false,
  ) {}

  async recentTurns(): Promise<ChatTurn[]> {
    return this.turns;
  }

  async hasNewerInbound(): Promise<boolean> {
    return this.newerInbound;
  }
}
