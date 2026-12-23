import type { ChatId } from "./chat_id.js";

/** Quién pidió el aviso. */
export enum ReminderRequester {
  CUSTOMER = "customer",
  OWNER = "owner",
}

export interface ReminderProps {
  readonly id: string;
  readonly chatId: ChatId;
  readonly customerId: string | null;
  readonly dueAt: Date;
  // Qué recordar, en español y corto («pagar los productos»).
  readonly topic: string;
  readonly aboutDebt: boolean;
  readonly requestedBy: ReminderRequester;
  readonly createdAt: Date;
  // Evita guardarlo dos veces si el mismo mensaje se procesa de nuevo.
  readonly sourceOperationId: string;
}

/** Un aviso programado para un chat, a una hora dada. */
export class Reminder {
  readonly id: string;
  readonly chatId: ChatId;
  readonly customerId: string | null;
  readonly dueAt: Date;
  readonly topic: string;
  readonly aboutDebt: boolean;
  readonly requestedBy: ReminderRequester;
  readonly createdAt: Date;
  readonly sourceOperationId: string;

  constructor(props: ReminderProps) {
    this.id = props.id;
    this.chatId = props.chatId;
    this.customerId = props.customerId;
    this.dueAt = props.dueAt;
    this.topic = props.topic;
    this.aboutDebt = props.aboutDebt;
    this.requestedBy = props.requestedBy;
    this.createdAt = props.createdAt;
    this.sourceOperationId = props.sourceOperationId;
  }
}
