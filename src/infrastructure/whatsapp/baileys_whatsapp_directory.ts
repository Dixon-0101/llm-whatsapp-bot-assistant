import type { WhatsAppDirectory } from "../../application/ports/whatsapp_directory.js";
import type { PhoneNumber } from "../../domain/phone_number.js";
import type { SocketProvider } from "./socket_provider.js";

/** Pregunta a WhatsApp si un número tiene cuenta. */
export class BaileysWhatsAppDirectory implements WhatsAppDirectory {
  constructor(private readonly sockets: SocketProvider) {}

  async hasWhatsApp(phone: PhoneNumber): Promise<boolean> {
    const results = await this.sockets.getOpenSocket().onWhatsApp(phone.digits);
    return results?.[0]?.exists ?? false;
  }
}
