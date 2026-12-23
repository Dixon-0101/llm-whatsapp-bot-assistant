import type { MessageLog } from "../../src/application/ports/message_log.js";
import type { SentMessage } from "../../src/application/ports/sent_message.js";
import type { IncomingMessage } from "../../src/domain/incoming_message.js";
import type { OutgoingMessage } from "../../src/domain/outgoing_message.js";

/** Historial en memoria: entrantes idempotentes por id, como en la base. */
export class InMemoryMessageLog implements MessageLog {
  readonly inbound: IncomingMessage[] = [];
  readonly outbound: { message: OutgoingMessage; sent: SentMessage }[] = [];
  shouldFailOutbound = false;

  async claimInbound(message: IncomingMessage): Promise<boolean> {
    if (this.inbound.some((existing) => existing.id === message.id)) {
      return false;
    }
    this.inbound.push(message);
    return true;
  }

  async recordOutbound(message: OutgoingMessage, sent: SentMessage): Promise<void> {
    if (this.shouldFailOutbound) {
      throw new Error("database down");
    }
    this.outbound.push({ message, sent });
  }
}
