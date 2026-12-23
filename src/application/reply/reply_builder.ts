import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { OutgoingMessage } from "../../domain/outgoing_message.js";

/** Arma la respuesta a un mensaje entrante (a un cliente o a la dueña). */
export interface ReplyBuilder {
  buildReply(message: IncomingMessage): Promise<OutgoingMessage>;
}
