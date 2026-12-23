import type { ChatPinner } from "../../src/application/ports/chat_pinner.js";
import type { MessageRef } from "../../src/domain/message_ref.js";

/** Pinner falso: registra qué se fijó y qué se desfijó, en orden. */
export class RecordingChatPinner implements ChatPinner {
  readonly actions: string[] = [];
  shouldFailUnpin = false;

  async pin(message: MessageRef): Promise<void> {
    this.actions.push(`pin:${message.value}`);
  }

  async unpin(message: MessageRef): Promise<void> {
    if (this.shouldFailUnpin) {
      throw new Error("unpin failed");
    }
    this.actions.push(`unpin:${message.value}`);
  }
}
