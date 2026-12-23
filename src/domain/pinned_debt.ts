import type { MessageRef } from "./message_ref.js";
import type { PhoneNumber } from "./phone_number.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface PinnedDebtProps {
  readonly customerId: string;
  // Número del bot en cuyo chat está fijado el mensaje.
  readonly line: PhoneNumber;
  readonly messageRef: MessageRef;
  readonly statementFingerprint: string;
  readonly pinnedAt: Date;
}

/** Mensaje de deuda fijado en el chat de un cliente, en una línea (número) concreta del bot. */
export class PinnedDebt {
  readonly customerId: string;
  readonly line: PhoneNumber;
  readonly messageRef: MessageRef;
  readonly statementFingerprint: string;
  readonly pinnedAt: Date;

  constructor(props: PinnedDebtProps) {
    this.customerId = props.customerId;
    this.line = props.line;
    this.messageRef = props.messageRef;
    this.statementFingerprint = props.statementFingerprint;
    this.pinnedAt = props.pinnedAt;
  }

  isOnLine(line: PhoneNumber): boolean {
    return this.line.equals(line);
  }

  /** Hay que renovarlo si lleva fijado al menos `renewAfterDays`. */
  isDueForRenewal(now: Date, renewAfterDays: number): boolean {
    return now.getTime() - this.pinnedAt.getTime() >= renewAfterDays * MS_PER_DAY;
  }

  renewedAt(at: Date): PinnedDebt {
    return new PinnedDebt({ ...this, pinnedAt: at });
  }
}
