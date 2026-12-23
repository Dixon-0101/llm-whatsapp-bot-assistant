import type { LedgerEntryKind } from "./ledger_entry_kind.js";
import type { Money } from "./money.js";
import type { PaymentEvidence } from "./payment_evidence.js";

const ITEM_SEPARATOR = ", ";
const NOTE_SEPARATOR = " · ";
const WHOLESALE_MARK = " (al mayor)";

/** Un producto de una venta por productos, tal como se vendió ese día. */
export interface SoldItem {
  readonly productName: string;
  readonly quantity: number;
  // true si se cobró al precio al mayor.
  readonly wholesale: boolean;
}

export interface LedgerEntryProps {
  readonly id: string;
  readonly customerId: string;
  readonly kind: LedgerEntryKind;
  readonly amount: Money;
  // Solo lo que no se deriva de otro dato (en una venta por productos, el detalle va en `items`).
  readonly note: string | null;
  // Productos de una venta por productos (vacío en las demás).
  readonly items?: readonly SoldItem[];
  readonly createdAt: Date;
  // Id del mensaje de la dueña que originó el movimiento: evita registrarlo dos veces.
  readonly sourceMessageId: string;
  // Referencia bancaria (pagos con comprobante y sus anulaciones).
  readonly paymentReference?: string | null;
  // Pagos que anotó el cliente: quedan por confirmar hasta que la dueña confirme que llegaron.
  readonly paymentEvidence?: PaymentEvidence | null;
  readonly confirmedAt?: Date | null;
  // Solo en anulaciones de venta: la venta que anula.
  readonly cancelsEntryId?: string | null;
}

/** Movimiento (venta o abono) en la cuenta de un cliente. Inmutable: los errores se corrigen con otro movimiento. */
export class LedgerEntry {
  readonly id: string;
  readonly customerId: string;
  readonly kind: LedgerEntryKind;
  readonly amount: Money;
  readonly note: string | null;
  readonly items: readonly SoldItem[];
  readonly createdAt: Date;
  readonly sourceMessageId: string;
  readonly paymentReference: string | null;
  readonly paymentEvidence: PaymentEvidence | null;
  readonly confirmedAt: Date | null;
  readonly cancelsEntryId: string | null;

  constructor(props: LedgerEntryProps) {
    this.id = props.id;
    this.customerId = props.customerId;
    this.kind = props.kind;
    this.amount = props.amount;
    this.note = props.note;
    this.items = props.items ?? [];
    this.createdAt = props.createdAt;
    this.sourceMessageId = props.sourceMessageId;
    this.paymentReference = props.paymentReference ?? null;
    this.paymentEvidence = props.paymentEvidence ?? null;
    this.confirmedAt = props.confirmedAt ?? null;
    this.cancelsEntryId = props.cancelsEntryId ?? null;
  }

  /** Cómo se describe: los productos vendidos («2 × Cuadernos (al mayor)») y la nota. */
  get description(): string | null {
    const items = this.items
      .map((item) => `${item.quantity} × ${item.productName}${item.wholesale ? WHOLESALE_MARK : ""}`)
      .join(ITEM_SEPARATOR);
    return [items, this.note].filter(Boolean).join(NOTE_SEPARATOR) || null;
  }

  /** Pago anotado por el cliente que la dueña todavía no confirma. */
  get awaitsConfirmation(): boolean {
    return this.paymentEvidence !== null && this.confirmedAt === null;
  }
}
