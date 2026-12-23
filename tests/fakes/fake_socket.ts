import type { WASocket } from "baileys";

type Listener = (payload: unknown) => void;

/** Socket falso de Baileys: permite emitir eventos de conexión a mano. */
export class FakeSocket {
  private readonly listeners = new Map<string, Listener[]>();
  isEnded = false;

  readonly ev = {
    on: (event: string, listener: Listener) => {
      this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    },
  };

  async end(): Promise<void> {
    this.isEnded = true;
  }

  emit(event: string, payload: unknown): void {
    (this.listeners.get(event) ?? []).forEach((listener) => listener(payload));
  }

  emitClose(statusCode?: number): void {
    const error = statusCode === undefined ? undefined : { output: { statusCode } };
    this.emit("connection.update", { connection: "close", lastDisconnect: { error, date: new Date() } });
  }

  emitOpen(): void {
    this.emit("connection.update", { connection: "open" });
  }

  asSocket(): WASocket {
    return this as unknown as WASocket;
  }
}
