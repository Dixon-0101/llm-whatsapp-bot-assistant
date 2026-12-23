import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { OutgoingMessage } from "../../domain/outgoing_message.js";

/** Una forma de responder a un mensaje (patrón Strategy). */
export interface ReplyStrategy {
  buildReply(message: IncomingMessage): OutgoingMessage;
}
