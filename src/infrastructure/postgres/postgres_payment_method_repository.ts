import type { Pool } from "pg";
import type { PaymentMethodRepository } from "../../application/ports/payment_method_repository.js";
import type { Currency } from "../../domain/currency.js";
import { PaymentMethod } from "../../domain/payment_method.js";
import { PaymentMethodKind } from "../../domain/payment_method_kind.js";
import { businessIdOf, catalogIdOf } from "./reference_sql.js";

const SELECT = `SELECT m.uuid AS id, k.code AS kind, cur.code AS currency, m.active, b.name AS bank, b.code AS bank_code,
    m.phone, m.id_document, m.account, m.email, m.holder, m.label, m.notes
  FROM payment_method m
  JOIN payment_method_kind k ON k.id = m.kind_id
  JOIN currency cur ON cur.id = m.currency_id
  LEFT JOIN bank b ON b.id = m.bank_id
  WHERE m.business_id = ${businessIdOf("$1")} AND m.deleted_at IS NULL`;

interface PaymentMethodRow {
  id: string;
  kind: PaymentMethodKind;
  currency: Currency;
  active: boolean;
  bank: string | null;
  bank_code: string | null;
  phone: string | null;
  id_document: string | null;
  account: string | null;
  email: string | null;
  holder: string | null;
  label: string | null;
  notes: string | null;
}

/**
 * Métodos de pago de un comercio en PostgreSQL. El nombre no se guarda: se arma con el tipo y el banco
 * («Pago Móvil Banesco»); solo los de tipo «otro» guardan el suyo (`label`).
 */
export class PostgresPaymentMethodRepository implements PaymentMethodRepository {
  constructor(
    private readonly pool: Pool,
    private readonly businessId: string,
    private readonly kindNames: Readonly<Record<PaymentMethodKind, string>>,
  ) {}

  async save(method: PaymentMethod): Promise<void> {
    if (method.bankCode && method.bank) {
      // Un banco que no estaba en la lista (la dueña dio su código): queda registrado.
      await this.pool.query("INSERT INTO bank (code, name) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING", [
        method.bankCode, method.bank,
      ]);
    }
    await this.pool.query(
      `INSERT INTO payment_method (uuid, business_id, kind_id, currency_id, bank_id, phone, id_document, account, email,
         holder, label, notes, active)
       VALUES ($1, ${businessIdOf("$2")}, ${catalogIdOf("payment_method_kind", "$3")}, ${catalogIdOf("currency", "$4")},
         ${catalogIdOf("bank", "$5")}, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (uuid) DO UPDATE SET kind_id = EXCLUDED.kind_id, currency_id = EXCLUDED.currency_id,
         bank_id = EXCLUDED.bank_id, phone = EXCLUDED.phone, id_document = EXCLUDED.id_document,
         account = EXCLUDED.account, email = EXCLUDED.email, holder = EXCLUDED.holder, label = EXCLUDED.label,
         notes = EXCLUDED.notes, active = EXCLUDED.active, updated_at = now()`,
      [method.id, this.businessId, method.kind, method.currency, method.bankCode, method.phone, method.idDocument,
        method.account, method.email, method.holder, method.kind === PaymentMethodKind.OTHER ? method.name : null,
        method.notes, method.active],
    );
  }

  // Son pocos por comercio: se comparan por su clave en la aplicación (la base no sabe normalizar nombres).
  async findByKey(key: string): Promise<PaymentMethod | null> {
    return (await this.select("")).find((method) => method.key === key) ?? null;
  }

  async listActive(): Promise<PaymentMethod[]> {
    return (await this.select("AND m.active")).sort((a, b) => a.name.localeCompare(b.name));
  }

  private async select(condition: string): Promise<PaymentMethod[]> {
    const result = await this.pool.query<PaymentMethodRow>(`${SELECT} ${condition}`, [this.businessId]);
    return result.rows.map((row) => this.toMethod(row));
  }

  private toMethod(row: PaymentMethodRow): PaymentMethod {
    const name = row.kind === PaymentMethodKind.OTHER && row.label
      ? row.label
      : [this.kindNames[row.kind], row.bank].filter(Boolean).join(" ");
    return new PaymentMethod({
      id: row.id, kind: row.kind, name, currency: row.currency, active: row.active,
      bank: row.bank, bankCode: row.bank_code, phone: row.phone, idDocument: row.id_document, account: row.account,
      email: row.email, holder: row.holder, notes: row.notes,
    });
  }
}
