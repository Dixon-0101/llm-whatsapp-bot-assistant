import type { Pool } from "pg";
import type { LedgerRepository } from "../../application/ports/ledger_repository.js";
import type { LedgerEntry } from "../../domain/ledger_entry.js";
import { insertLedgerEntry, type LedgerRow, SELECT_LEDGER, toLedgerEntry } from "./ledger_entry_sql.js";
import { businessIdOf } from "./reference_sql.js";

// Anulaciones activas del pago `e`.
const REVERSED = `EXISTS (SELECT 1 FROM ledger_entry r JOIN ledger_entry_kind rk ON rk.id = r.kind_id
  WHERE r.target_entry_id = e.id AND rk.code = 'payment_reversal' AND r.deleted_at IS NULL)`;
// Pagos de clientes sin confirmar y sin anular (una anulación, aunque luego se restaure, ya es decisión de la dueña).
const UNCONFIRMED = `k.code = 'payment' AND e.payment_evidence_id IS NOT NULL AND e.confirmed_at IS NULL AND NOT ${REVERSED}`;

/** Ventas y abonos de un comercio en PostgreSQL. */
export class PostgresLedgerRepository implements LedgerRepository {
  constructor(
    private readonly pool: Pool,
    private readonly businessId: string,
  ) {}

  record(entry: LedgerEntry): Promise<boolean> {
    return insertLedgerEntry(this.pool, this.businessId, entry);
  }

  entriesFor(customerId: string): Promise<LedgerEntry[]> {
    return this.select("AND c.uuid = $2 ORDER BY e.created_at, e.id", [customerId]);
  }

  async findPaymentByReference(reference: string): Promise<LedgerEntry | null> {
    const [entry] = await this.select("AND k.code = 'payment' AND e.payment_reference = $2", [reference]);
    return entry ?? null;
  }

  isReversed(reference: string): Promise<boolean> {
    return this.hasLinkedEntry("payment_reversal", reference);
  }

  isRestored(reference: string): Promise<boolean> {
    return this.hasLinkedEntry("payment_restoration", reference);
  }

  allEntries(): Promise<LedgerEntry[]> {
    return this.select("ORDER BY e.created_at, e.id", []);
  }

  unconfirmedPayments(): Promise<LedgerEntry[]> {
    return this.select(`AND ${UNCONFIRMED} ORDER BY e.created_at, e.id`, []);
  }

  async confirmPayment(reference: string, at: Date): Promise<boolean> {
    const result = await this.pool.query(
      `UPDATE ledger_entry e SET confirmed_at = $3
       FROM ledger_entry_kind k
       WHERE k.id = e.kind_id AND e.business_id = ${businessIdOf("$1")} AND e.payment_reference = $2
         AND e.deleted_at IS NULL AND ${UNCONFIRMED}`,
      [this.businessId, reference, at],
    );
    return result.rowCount === 1;
  }

  private async hasLinkedEntry(kind: string, reference: string): Promise<boolean> {
    const result = await this.pool.query(
      `SELECT 1 FROM ledger_entry e
       JOIN ledger_entry_kind k ON k.id = e.kind_id
       JOIN ledger_entry payment ON payment.id = e.target_entry_id
       WHERE e.business_id = ${businessIdOf("$1")} AND k.code = $2 AND payment.payment_reference = $3
         AND e.deleted_at IS NULL`,
      [this.businessId, kind, reference],
    );
    return (result.rowCount ?? 0) > 0;
  }

  private async select(rest: string, params: unknown[]): Promise<LedgerEntry[]> {
    const result = await this.pool.query<LedgerRow>(`${SELECT_LEDGER} ${rest}`, [this.businessId, ...params]);
    return result.rows.map(toLedgerEntry);
  }
}
