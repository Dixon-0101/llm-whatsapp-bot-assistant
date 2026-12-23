import type { MessageRef } from "../../domain/message_ref.js";

/** Resultado de un envío exitoso: la referencia sirve para fijar el mensaje después. */
export interface SentMessage {
  readonly ref: MessageRef;
}
