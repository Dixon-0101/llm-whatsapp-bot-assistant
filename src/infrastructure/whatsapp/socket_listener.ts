import type { WASocket } from "baileys";

/** Pieza que se engancha a cada socket nuevo (también tras una reconexión). */
export interface SocketListener {
  attach(socket: WASocket): void;
}
