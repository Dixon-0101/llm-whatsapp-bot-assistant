import type { Currency } from "../../domain/currency.js";
import { LedgerEntry, type SoldItem } from "../../domain/ledger_entry.js";
import { LedgerEntryKind } from "../../domain/ledger_entry_kind.js";
import { Money } from "../../domain/money.js";
import type { PaymentEvidence } from "../../domain/payment_evidence.js";
import { businessIdOf, type Queryable } from "./reference_sql.js";

export type { Queryable } from "./reference_sql.js";

// Las anulaciones y restauraciones de un pago se enlazan con él por su referencia; la anulación de una venta, por su id.
const LINKED_BY_REFERENCE = new Set<LedgerEntryKind>([LedgerEntryKind.PAYMENT_REVERSAL, LedgerEntryKind.PAYMENT_RESTORATION]);

/**
 * Consulta base de movimientos de un comercio (`$1` = código del comercio). La referencia de una anulación o
 * restauración es la del pago al que apunta; los productos vendidos salen de `sale_item`.
 */
export const SELECT_LEDGER = `SELECT e.uuid AS id, c.uuid AS customer_id, k.code AS kind, e.amount_minor,
    cur.code AS currency, e.note, e.created_at, e.source_operation_id,
    coalesce(e.payment_reference, t.payment_reference) AS payment_reference, ev.code AS payment_evidence,
    e.confirmed_at, t.uuid AS target_id,
    (SELECT coalesce(json_agg(json_build_object('productName', p.name, 'quantity', s.quantity, 'wholesale', s.wholesale)
                              ORDER BY s.id), '[]')
       FROM sale_item s JOIN product p ON p.id = s.product_id
      WHERE s.ledger_entry_id = e.id AND s.deleted_at IS NULL) AS items
  FROM ledger_entry e
  JOIN customer c ON c.id = e.customer_id
  JOIN ledger_entry_kind k ON k.id = e.kind_id
  JOIN currency cur ON cur.id = e.currency_id
  LEFT JOIN payment_evidence ev ON ev.id = e.payment_evidence_id
  LEFT JOIN ledger_entry t ON t.id = e.target_entry_id
  WHERE e.business_id = ${businessIdOf("$1")} AND e.deleted_at IS NULL`;

export interface LedgerRow {
  id: string;
  customer_id: string;
  kind: LedgerEntryKind;
  // pg devuelve bigint como texto para no perder precisión.
  amount_minor: string;
  currency: Currency;
  note: string | null;
  created_at: Date;
  source_operation_id: string;
  payment_reference: string | null;
  payment_evidence: PaymentEvidence | null;
  confirmed_at: Date | null;
  target_id: string | null;
  items: SoldItem[];
}

/**
 * Inserta un movimiento; ignora repetidos (misma operación, misma referencia o el mismo movimiento ya anulado).
 * Devuelve true si entró. Se usa desde el repositorio y desde la transacción de ventas por productos.
 */
export async function insertLedgerEntry(db: Queryable, businessId: string, entry: LedgerEntry): Promise<boolean> {
  const byReference = LINKED_BY_REFERENCE.has(entry.kind) ? entry.paymentReference : null;
  const result = await db.query(
    `INSERT INTO ledger_entry (uuid, business_id, customer_id, kind_id, amount_minor, currency_id, note, created_at,
       source_operation_id, payment_reference, payment_evidence_id, confirmed_at, target_entry_id)
     SELECT $1, b.id, c.id, k.id, $5, cur.id, $7, $8, $9, $10, ev.id, $12,
            (SELECT t.id FROM ledger_entry t JOIN ledger_entry_kind tk ON tk.id = t.kind_id
              WHERE t.business_id = b.id AND (t.uuid = $13::uuid OR (tk.code = 'payment' AND t.payment_reference = $14::text)))
     FROM business b
     JOIN customer c ON c.business_id = b.id AND c.uuid = $2
     JOIN ledger_entry_kind k ON k.code = $4
     JOIN currency cur ON cur.code = $6
     LEFT JOIN payment_evidence ev ON ev.code = $11
     WHERE b.code = $3
     ON CONFLICT DO NOTHING`,
    [entry.id, entry.customerId, businessId, entry.kind, entry.amount.minorUnits, entry.amount.currency, entry.note,
      entry.createdAt, entry.sourceMessageId, entry.kind === LedgerEntryKind.PAYMENT ? entry.paymentReference : null,
      entry.paymentEvidence, entry.confirmedAt, entry.cancelsEntryId, byReference],
  );
  return result.rowCount === 1;
}

export function toLedgerEntry(row: LedgerRow): LedgerEntry {
  return new LedgerEntry({
    id: row.id,
    customerId: row.customer_id,
    kind: row.kind,
    amount: Money.fromMinorUnits(Number(row.amount_minor), row.currency),
    note: row.note,
    items: row.items,
    createdAt: row.created_at,
    sourceMessageId: row.source_operation_id,
    paymentReference: row.payment_reference,
    paymentEvidence: row.payment_evidence,
    confirmedAt: row.confirmed_at,
    cancelsEntryId: row.kind === LedgerEntryKind.SALE_CANCELLATION ? row.target_id : null,
  });
}
