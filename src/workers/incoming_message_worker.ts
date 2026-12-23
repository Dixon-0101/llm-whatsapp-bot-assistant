import type { EventBus } from "../application/events/event_bus.js";
import { EventName } from "../application/events/event_name.js";
import type { MessageBatcher } from "../application/message_batcher.js";

/** Escucha `message.received` y pasa cada mensaje al agrupador, que responde los seguidos de una vez. */
export class IncomingMessageWorker {
  constructor(
    private readonly events: EventBus,
    private readonly batcher: MessageBatcher,
  ) {}

  start(): void {
    this.events.subscribe(EventName.MESSAGE_RECEIVED, async ({ message }) => {
      await this.batcher.push(message);
    });
  }
}
