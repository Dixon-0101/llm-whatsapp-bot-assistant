import type { Pool } from "pg";
import type { BankEntry } from "../../application/payment_methods/bank_directory.js";

/** Bancos y sus otros nombres, desde la base (única fuente de la lista). Se leen una vez al arrancar. */
export class PostgresBankCatalog {
  constructor(private readonly pool: Pool) {}

  async load(): Promise<BankEntry[]> {
    const result = await this.pool.query<{ code: string; name: string; aliases: string[] }>(
      `SELECT b.code, b.name,
              coalesce(array_agg(a.alias ORDER BY a.id) FILTER (WHERE a.id IS NOT NULL), '{}') AS aliases
       FROM bank b LEFT JOIN bank_alias a ON a.bank_id = b.id AND a.deleted_at IS NULL
       WHERE b.deleted_at IS NULL AND b.active
       GROUP BY b.id ORDER BY b.code`,
    );
    return result.rows;
  }
}
