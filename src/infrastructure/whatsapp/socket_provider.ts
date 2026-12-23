import type { WASocket } from "baileys";

/** Entrega el socket abierto en este momento; lanza `WhatsAppNotConnected` si no hay. */
export interface SocketProvider {
  getOpenSocket(): WASocket;
}
