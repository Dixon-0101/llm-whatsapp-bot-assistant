import type { LedgerRepository } from "../../src/application/ports/ledger_repository.js";
import { LedgerEntry } from "../../src/domain/ledger_entry.js";

/** Movimientos en memoria, idempotentes por `sourceMessageId` como en la base. */
export class InMemoryLedgerRepository implements LedgerRepository {
  private readonly entries: LedgerEntry[] = [];

  async record(entry: LedgerEntry): Promise<boolean> {
    const sameOperation = this.entries.some((existing) => existing.sourceMessageId === entry.sourceMessageId);
    const sameReference = entry.paymentReference !== null && this.entries.some(
      (existing) => existing.kind === entry.kind && existing.paymentReference === entry.paymentReference,
    );
    if (sameOperation || sameReference) {
      return false;
    }
    this.entries.push(entry);
    return true;
  }

  async entriesFor(customerId: string): Promise<LedgerEntry[]> {
    return this.entries.filter((entry) => entry.customerId === customerId);
  }

  async findPaymentByReference(reference: string): Promise<LedgerEntry | null> {
    return this.entries.find((entry) => entry.kind === "payment" && entry.paymentReference === reference) ?? null;
  }

  async isReversed(reference: string): Promise<boolean> {
    return this.entries.some((entry) => entry.kind === "payment_reversal" && entry.paymentReference === reference);
  }

  async isRestored(reference: string): Promise<boolean> {
    return this.entries.some((entry) => entry.kind === "payment_restoration" && entry.paymentReference === reference);
  }

  async allEntries(): Promise<LedgerEntry[]> {
    return [...this.entries];
  }

  async unconfirmedPayments(): Promise<LedgerEntry[]> {
    return this.entries.filter((entry) => this.isUnconfirmed(entry));
  }

  async confirmPayment(reference: string, at: Date): Promise<boolean> {
    const index = this.entries.findIndex((entry) => entry.paymentReference === reference && this.isUnconfirmed(entry));
    if (index < 0) {
      return false;
    }
    this.entries[index] = new LedgerEntry({ ...this.entries[index], confirmedAt: at });
    return true;
  }

  private isUnconfirmed(entry: LedgerEntry): boolean {
    return entry.kind === "payment" && entry.awaitsConfirmation && !this.entries.some(
      (other) => other.kind === "payment_reversal" && other.paymentReference === entry.paymentReference);
  }
}
