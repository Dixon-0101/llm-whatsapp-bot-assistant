import { describeError } from "../application/errors/describe_error.js";
import type { Alert } from "../application/alerts/alert.js";
import type { ConnectionLossKind } from "../application/events/connection_loss_kind.js";
import type { EventBus } from "../application/events/event_bus.js";
import { EventName } from "../application/events/event_name.js";
import type { Logger } from "../application/ports/logger.js";
import type { Notifier } from "../application/ports/notifier.js";

/** Avisa a una persona cuando la conexión con WhatsApp se pierde de forma definitiva. */
export class ConnectionAlertWorker {
  constructor(
    private readonly events: EventBus,
    private readonly notifier: Notifier,
    // Un Record obliga a tener una alerta para cada tipo de pérdida: no hay caso sin aviso.
    private readonly alerts: Readonly<Record<ConnectionLossKind, Alert>>,
    private readonly logger: Logger,
  ) {}

  start(): void {
    this.events.subscribe(EventName.CONNECTION_LOST, async ({ kind }) => this.alert(kind));
  }

  private async alert(kind: ConnectionLossKind): Promise<void> {
    try {
      await this.notifier.notify(this.alerts[kind]);
    } catch (error) {
      this.logger.error("Alert delivery failed", { kind, error: describeError(error) });
    }
  }
}
