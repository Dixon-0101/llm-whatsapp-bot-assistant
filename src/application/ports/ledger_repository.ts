import type { LedgerEntry } from "../../domain/ledger_entry.js";

/** Ventas y abonos de UN comercio. */
export interface LedgerRepository {
  /**
   * Registra el movimiento. Devuelve `false` si ya existía (el mismo mensaje procesado dos veces, o la misma
   * referencia de pago): así nunca se duplica una venta, un abono ni una anulación.
   */
  record(entry: LedgerEntry): Promise<boolean>;
  entriesFor(customerId: string): Promise<LedgerEntry[]>;
  /** El pago (no la anulación) con esa referencia, si ya se registró. */
  findPaymentByReference(reference: string): Promise<LedgerEntry | null>;
  /** true si el pago con esa referencia ya fue anulado. */
  isReversed(reference: string): Promise<boolean>;
  /** true si la anulación de ese pago ya fue deshecha. */
  isRestored(reference: string): Promise<boolean>;
  allEntries(): Promise<LedgerEntry[]>;
  /** Pagos anotados por clientes que la dueña no ha confirmado ni anulado, del más viejo al más nuevo. */
  unconfirmedPayments(): Promise<LedgerEntry[]>;
  /** Marca como confirmado el pago con esa referencia. false si no había nada que confirmar. */
  confirmPayment(reference: string, at: Date): Promise<boolean>;
}
