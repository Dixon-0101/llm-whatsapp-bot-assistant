import type { ConnectionState, WASocket } from "baileys";
import { describeError } from "../../application/errors/describe_error.js";
import { ConnectionLossKind } from "../../application/events/connection_loss_kind.js";
import type { EventBus } from "../../application/events/event_bus.js";
import { EventName } from "../../application/events/event_name.js";
import type { Logger } from "../../application/ports/logger.js";
import type { DisconnectPolicy } from "./disconnect_policy.js";
import type { ExponentialBackoff } from "./exponential_backoff.js";
import type { QrPresenter } from "./qr_presenter.js";
import type { SocketFactory } from "./socket_factory.js";
import type { SocketListener } from "./socket_listener.js";
import type { SocketProvider } from "./socket_provider.js";
import { WhatsAppNotConnected } from "./whatsapp_not_connected.js";

export interface BaileysConnectionDeps {
  readonly sockets: SocketFactory;
  readonly listeners: readonly SocketListener[];
  readonly qrPresenter: QrPresenter;
  readonly backoff: ExponentialBackoff;
  readonly disconnects: DisconnectPolicy;
  readonly events: EventBus;
  readonly logger: Logger;
}

/**
 * Ciclo de vida de la conexión con WhatsApp: abre el socket, muestra el QR y reconecta ante cortes
 * temporales con espera creciente. Los cortes definitivos (sesión cerrada, baneo, sesión desplazada)
 * no se reintentan: se publica `connection.lost` para que una persona actúe.
 */
export class BaileysConnection implements SocketProvider {
  private socket: WASocket | undefined;
  private isOpen = false;
  private isStopping = false;
  private failedAttempts = 0;

  constructor(
    private readonly maxReconnectAttempts: number,
    private readonly deps: BaileysConnectionDeps,
  ) {}

  async start(): Promise<void> {
    const socket = await this.deps.sockets.create();
    socket.ev.on("connection.update", (update) => this.onConnectionUpdate(update));
    this.deps.listeners.forEach((listener) => listener.attach(socket));
    this.socket = socket;
  }

  getOpenSocket(): WASocket {
    if (!this.socket || !this.isOpen) {
      throw new WhatsAppNotConnected();
    }
    return this.socket;
  }

  async stop(): Promise<void> {
    this.isStopping = true;
    this.isOpen = false;
    await this.socket?.end(undefined);
  }

  private onConnectionUpdate(update: Partial<ConnectionState>): void {
    if (update.qr) {
      this.deps.qrPresenter.present(update.qr);
    }
    if (update.connection === "open") {
      return this.onOpen();
    }
    if (update.connection === "close") {
      return this.onClose(update.lastDisconnect?.error);
    }
  }

  private onOpen(): void {
    this.isOpen = true;
    this.failedAttempts = 0;
    this.deps.logger.info("WhatsApp connection open");
    void this.deps.events.publish(EventName.CONNECTION_OPENED, {});
  }

  private onClose(error: unknown): void {
    this.isOpen = false;
    if (this.isStopping) {
      return;
    }
    const statusCode = statusCodeOf(error);
    const permanentLoss = this.deps.disconnects.permanentLossFor(statusCode);
    if (permanentLoss) {
      return this.giveUp(permanentLoss, `status code ${statusCode}`);
    }
    this.scheduleReconnect(statusCode);
  }

  private scheduleReconnect(statusCode: number | undefined): void {
    if (this.failedAttempts >= this.maxReconnectAttempts) {
      return this.giveUp(ConnectionLossKind.RECONNECT_EXHAUSTED, `${this.failedAttempts} attempts`);
    }
    this.failedAttempts += 1;
    const delayMs = this.deps.backoff.delayFor(this.failedAttempts);
    this.deps.logger.warn("WhatsApp connection closed; reconnecting", {
      statusCode,
      attempt: this.failedAttempts,
      delayMs,
    });
    setTimeout(() => void this.restart(), delayMs);
  }

  private async restart(): Promise<void> {
    try {
      await this.start();
    } catch (error) {
      this.deps.logger.error("WhatsApp reconnect failed", { error: describeError(error) });
      this.scheduleReconnect(undefined);
    }
  }

  private giveUp(kind: ConnectionLossKind, detail: string): void {
    this.deps.logger.error("WhatsApp connection lost", { kind, detail });
    void this.deps.events.publish(EventName.CONNECTION_LOST, { kind, detail });
  }
}

// Baileys entrega el motivo del corte como un error Boom con `output.statusCode`.
function statusCodeOf(error: unknown): number | undefined {
  const output = (error as { output?: { statusCode?: number } } | undefined)?.output;
  return output?.statusCode;
}
