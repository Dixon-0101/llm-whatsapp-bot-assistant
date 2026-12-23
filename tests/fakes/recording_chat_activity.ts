import type { ChatActivity } from "../../src/application/ports/chat_activity.js";
import type { ChatId } from "../../src/domain/chat_id.js";
import type { IncomingMessage } from "../../src/domain/incoming_message.js";

/** Registra en orden las señales de actividad; puede fallar a propósito. */
export class RecordingChatActivity implements ChatActivity {
  readonly signals: string[] = [];
  shouldFail = false;

  async markRead(message: IncomingMessage): Promise<void> {
    this.record(`read:${message.id}`);
  }

  async showTyping(chatId: ChatId): Promise<void> {
    this.record(`typing:${chatId.value}`);
  }

  async stopTyping(chatId: ChatId): Promise<void> {
    this.record(`paused:${chatId.value}`);
  }

  private record(signal: string): void {
    if (this.shouldFail) {
      throw new Error("socket closed");
    }
    this.signals.push(signal);
  }
}
