import type { WASocket } from "baileys";

/** Crea un socket de WhatsApp listo para usar, con la sesión guardada. */
export interface SocketFactory {
  create(): Promise<WASocket>;
}
