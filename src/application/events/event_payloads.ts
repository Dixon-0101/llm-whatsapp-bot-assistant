import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { ReplyOutcome } from "../reply/reply_outcome.js";
import type { ConnectionLossKind } from "./connection_loss_kind.js";
import type { EventName } from "./event_name.js";

/**
 * Datos de cada evento. `messageId` hace de correlation id entre
 * `message.received` y su `reply.sent` / `reply.failed`.
 */
export interface EventPayloads {
  [EventName.MESSAGE_RECEIVED]: { readonly message: IncomingMessage };
  [EventName.REPLY_SENT]: { readonly messageId: string };
  [EventName.REPLY_FAILED]: { readonly messageId: string; readonly outcome: ReplyOutcome };
  [EventName.CONNECTION_OPENED]: Record<string, never>;
  [EventName.CONNECTION_LOST]: { readonly kind: ConnectionLossKind; readonly detail: string };
  // `reversal`: la dueña anuló un pago; puede deshacerlo enseguida, así que el saldo fijado espera un poco.
  [EventName.DEBT_CHANGED]: { readonly customerId: string; readonly reversal?: boolean };
}

export type EventHandler<E extends EventName> = (payload: EventPayloads[E]) => Promise<void>;
