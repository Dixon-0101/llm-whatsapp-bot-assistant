import type { MessageRef } from "../../domain/message_ref.js";

/** Fija y desfija mensajes ya enviados en un chat. */
export interface ChatPinner {
  pin(message: MessageRef): Promise<void>;
  unpin(message: MessageRef): Promise<void>;
}
