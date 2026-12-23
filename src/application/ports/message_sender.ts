import type { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { SentMessage } from "./sent_message.js";

/**
 * Envía un mensaje por el canal que sea (hoy WhatsApp vía Baileys).
 * Si sabe con certeza que el mensaje no salió, lanza `MessageNotSent`; cualquier otro error
 * significa que el envío quedó sin confirmar.
 */
export interface MessageSender {
  send(message: OutgoingMessage): Promise<SentMessage>;
}
