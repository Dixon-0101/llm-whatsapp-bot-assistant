import { jidDecode } from "baileys";
import type { LineIdentity } from "../../application/ports/line_identity.js";
import { PhoneNumber } from "../../domain/phone_number.js";
import type { SocketProvider } from "./socket_provider.js";
import { WhatsAppNotConnected } from "./whatsapp_not_connected.js";

/** Lee el número del bot desde la sesión abierta de Baileys (`socket.user.id`). */
export class BaileysLineIdentity implements LineIdentity {
  constructor(private readonly sockets: SocketProvider) {}

  current(): PhoneNumber {
    const digits = jidDecode(this.sockets.getOpenSocket().user?.id)?.user;
    if (!digits) {
      throw new WhatsAppNotConnected();
    }
    return PhoneNumber.fromInternational(digits);
  }
}
