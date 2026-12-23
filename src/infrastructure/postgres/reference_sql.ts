import type { Pool, PoolClient } from "pg";

export type Queryable = Pool | PoolClient;

/** Id interno del comercio a partir de su código (el `BUSINESS_ID` del `.env`). */
export function businessIdOf(param: string): string {
  return `(SELECT id FROM business WHERE code = ${param})`;
}

/** Id interno de una fila de catálogo (`currency`, `ledger_entry_kind`, ...) a partir de su código. */
export function catalogIdOf(table: string, param: string): string {
  return `(SELECT id FROM ${table} WHERE code = ${param})`;
}

/** Id interno de una fila a partir de su uuid (el id que usa la aplicación). */
export function idOfUuid(table: string, param: string): string {
  return `(SELECT id FROM ${table} WHERE uuid = ${param})`;
}

/** Registra el comercio si es la primera vez que arranca. */
export async function ensureBusiness(db: Queryable, code: string): Promise<void> {
  await db.query("INSERT INTO business (code) VALUES ($1) ON CONFLICT (code) DO NOTHING", [code]);
}

/** Id interno de la persona con ese teléfono; la crea si no existe. */
export async function ensurePerson(db: Queryable, phone: string): Promise<string> {
  const result = await db.query<{ id: string }>(
    `WITH created AS (INSERT INTO person (phone) VALUES ($1) ON CONFLICT (phone) DO NOTHING RETURNING id)
     SELECT id FROM created UNION ALL SELECT id FROM person WHERE phone = $1 LIMIT 1`,
    [phone],
  );
  return result.rows[0].id;
}

/** Id interno de la línea del bot con ese número; la registra para el comercio si es nueva. */
export async function ensureLine(db: Queryable, businessCode: string, phone: string): Promise<string> {
  const result = await db.query<{ id: string }>(
    `WITH created AS (
       INSERT INTO bot_line (business_id, phone) VALUES (${businessIdOf("$1")}, $2)
       ON CONFLICT (phone) DO NOTHING RETURNING id
     )
     SELECT id FROM created UNION ALL SELECT id FROM bot_line WHERE phone = $2 LIMIT 1`,
    [businessCode, phone],
  );
  return result.rows[0].id;
}

/** Ejecuta `work` en una transacción (todo o nada). */
export async function inTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
