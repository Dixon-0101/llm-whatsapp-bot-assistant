import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { SentMessage } from "./sent_message.js";

/**
 * Historial de mensajes del comercio: lo que entra y lo que sale, con la línea del bot.
 * Vive en la base, así que sobrevive a reinicios y a un cambio de número.
 */
export interface MessageLog {
  /** Guarda el mensaje entrante. Devuelve `false` si ya estaba: así se atiende una sola vez. */
  claimInbound(message: IncomingMessage): Promise<boolean>;
  recordOutbound(message: OutgoingMessage, sent: SentMessage): Promise<void>;
}
