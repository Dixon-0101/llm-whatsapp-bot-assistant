import type { EventName } from "./event_name.js";
import type { EventHandler, EventPayloads } from "./event_payloads.js";

/** Publica eventos y reparte cada uno entre sus suscriptores. */
export interface EventBus {
  publish<E extends EventName>(name: E, payload: EventPayloads[E]): Promise<void>;
  subscribe<E extends EventName>(name: E, handler: EventHandler<E>): void;
}
