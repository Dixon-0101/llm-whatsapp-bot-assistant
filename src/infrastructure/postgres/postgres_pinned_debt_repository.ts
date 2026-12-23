import type { Pool } from "pg";
import type { PinnedDebtRepository } from "../../application/ports/pinned_debt_repository.js";
import { MessageRef } from "../../domain/message_ref.js";
import { PhoneNumber } from "../../domain/phone_number.js";
import { PinnedDebt } from "../../domain/pinned_debt.js";
import { businessIdOf, ensureLine } from "./reference_sql.js";

const SELECT = `SELECT c.uuid AS customer_id, l.phone AS line_phone, d.message_ref, d.statement_fingerprint, d.pinned_at
  FROM pinned_debt d
  JOIN customer c ON c.id = d.customer_id
  JOIN bot_line l ON l.id = d.line_id
  WHERE c.business_id = ${businessIdOf("$1")} AND d.deleted_at IS NULL`;
const CUSTOMER_ID = `(SELECT id FROM customer WHERE business_id = ${businessIdOf("$1")} AND uuid = $2)`;

interface PinnedDebtRow {
  customer_id: string;
  line_phone: string;
  message_ref: string;
  statement_fingerprint: string;
  pinned_at: Date;
}

/** Mensajes de deuda fijados de un comercio en PostgreSQL (uno vigente por cliente). */
export class PostgresPinnedDebtRepository implements PinnedDebtRepository {
  constructor(
    private readonly pool: Pool,
    private readonly businessId: string,
  ) {}

  async find(customerId: string): Promise<PinnedDebt | null> {
    const result = await this.pool.query<PinnedDebtRow>(`${SELECT} AND c.uuid = $2`, [this.businessId, customerId]);
    return result.rows[0] ? toPinnedDebt(result.rows[0]) : null;
  }

  async save(pinned: PinnedDebt): Promise<void> {
    const lineId = await ensureLine(this.pool, this.businessId, pinned.line.digits);
    await this.pool.query(
      `INSERT INTO pinned_debt (customer_id, line_id, message_ref, statement_fingerprint, pinned_at)
       VALUES (${CUSTOMER_ID}, $3, $4, $5, $6)
       ON CONFLICT (customer_id) WHERE deleted_at IS NULL DO UPDATE SET
         line_id = EXCLUDED.line_id,
         message_ref = EXCLUDED.message_ref,
         statement_fingerprint = EXCLUDED.statement_fingerprint,
         pinned_at = EXCLUDED.pinned_at`,
      [this.businessId, pinned.customerId, lineId, pinned.messageRef.value, pinned.statementFingerprint, pinned.pinnedAt],
    );
  }

  /** Borrado lógico: el registro de lo que se fijó queda con `deleted_at`. */
  async remove(customerId: string): Promise<void> {
    await this.pool.query(
      `UPDATE pinned_debt SET deleted_at = now(), active = false WHERE customer_id = ${CUSTOMER_ID} AND deleted_at IS NULL`,
      [this.businessId, customerId],
    );
  }

  async listAll(): Promise<PinnedDebt[]> {
    const result = await this.pool.query<PinnedDebtRow>(SELECT, [this.businessId]);
    return result.rows.map(toPinnedDebt);
  }
}

function toPinnedDebt(row: PinnedDebtRow): PinnedDebt {
  return new PinnedDebt({
    customerId: row.customer_id,
    line: PhoneNumber.fromInternational(row.line_phone),
    messageRef: new MessageRef(row.message_ref),
    statementFingerprint: row.statement_fingerprint,
    pinnedAt: row.pinned_at,
  });
}
