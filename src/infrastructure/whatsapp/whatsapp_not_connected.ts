import { MessageNotSent } from "../../application/errors/message_not_sent.js";

/** No hay conexión abierta con WhatsApp: el mensaje no se intentó enviar. */
export class WhatsAppNotConnected extends MessageNotSent {
  constructor() {
    super("WhatsApp connection is not open");
  }
}
