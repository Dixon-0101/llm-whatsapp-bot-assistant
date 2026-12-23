import type { WASocket } from "baileys";
import type { SocketFactory } from "../../src/infrastructure/whatsapp/socket_factory.js";
import { FakeSocket } from "./fake_socket.js";

/** Fábrica falsa: cada `create` entrega un `FakeSocket` nuevo y lo guarda para la prueba. */
export class FakeSocketFactory implements SocketFactory {
  readonly created: FakeSocket[] = [];

  async create(): Promise<WASocket> {
    const socket = new FakeSocket();
    this.created.push(socket);
    return socket.asSocket();
  }

  latest(): FakeSocket {
    const socket = this.created.at(-1);
    if (!socket) {
      throw new Error("No socket was created");
    }
    return socket;
  }
}
