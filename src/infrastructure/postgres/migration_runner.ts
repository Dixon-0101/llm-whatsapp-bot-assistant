import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Pool, PoolClient } from "pg";
import type { Logger } from "../../application/ports/logger.js";

const MIGRATION_FILE = /^\d+_[\w-]+\.sql$/;
// Número fijo para el candado: varios contenedores (un comercio cada uno) pueden arrancar a la vez.
const MIGRATIONS_LOCK_ID = 727_001;

/**
 * Aplica, en orden y una sola vez, los archivos `.sql` de la carpeta de migraciones.
 * Cada migración corre en su transacción; un candado evita que dos procesos migren a la vez.
 */
export class MigrationRunner {
  constructor(
    private readonly pool: Pool,
    private readonly directory: string,
    private readonly logger: Logger,
  ) {}

  async run(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT pg_advisory_lock($1)", [MIGRATIONS_LOCK_ID]);
      await this.applyPending(client);
    } finally {
      await client.query("SELECT pg_advisory_unlock($1)", [MIGRATIONS_LOCK_ID]);
      client.release();
    }
  }

  private async applyPending(client: PoolClient): Promise<void> {
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const applied = await this.appliedNames(client);
    for (const name of await this.migrationFiles()) {
      if (!applied.has(name)) {
        await this.apply(client, name);
      }
    }
  }

  private async apply(client: PoolClient, name: string): Promise<void> {
    const sql = await readFile(path.join(this.directory, name), "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    this.logger.info("Migration applied", { name });
  }

  private async appliedNames(client: PoolClient): Promise<Set<string>> {
    const result = await client.query<{ name: string }>("SELECT name FROM schema_migrations");
    return new Set(result.rows.map((row) => row.name));
  }

  private async migrationFiles(): Promise<string[]> {
    return (await readdir(this.directory)).filter((file) => MIGRATION_FILE.test(file)).sort();
  }
}
