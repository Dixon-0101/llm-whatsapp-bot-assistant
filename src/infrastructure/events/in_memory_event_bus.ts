import { describeError } from "../../application/errors/describe_error.js";
import type { EventBus } from "../../application/events/event_bus.js";
import type { EventName } from "../../application/events/event_name.js";
import type { EventHandler, EventPayloads } from "../../application/events/event_payloads.js";
import type { Logger } from "../../application/ports/logger.js";

type AnyHandler = (payload: unknown) => Promise<void>;

/**
 * Bus de eventos en memoria, dentro del mismo proceso.
 * Entrega a los suscriptores **en orden de suscripción, uno tras otro**: así, por ejemplo, la alerta por
 * Telegram termina antes de que otro suscriptor apague el proceso.
 * Un suscriptor que falla no impide que los demás reciban el evento; el fallo queda registrado.
 */
export class InMemoryEventBus implements EventBus {
  private readonly handlers = new Map<EventName, AnyHandler[]>();

  constructor(private readonly logger: Logger) {}

  subscribe<E extends EventName>(name: E, handler: EventHandler<E>): void {
    const current = this.handlers.get(name) ?? [];
    this.handlers.set(name, [...current, handler as AnyHandler]);
  }

  async publish<E extends EventName>(name: E, payload: EventPayloads[E]): Promise<void> {
    for (const handler of this.handlers.get(name) ?? []) {
      await this.deliver(name, handler, payload);
    }
  }

  private async deliver(name: EventName, handler: AnyHandler, payload: unknown): Promise<void> {
    try {
      await handler(payload);
    } catch (error) {
      this.logger.error("Event handler failed", { event: name, error: describeError(error) });
    }
  }
}
