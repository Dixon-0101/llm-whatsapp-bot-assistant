import type { Pool } from "pg";
import type { Logger } from "../../application/ports/logger.js";
import type { ProductMediaRepository } from "../../application/ports/product_media_repository.js";
import { ProductMedia } from "../../domain/product_media.js";
import type { MediaFileStore } from "../files/media_file_store.js";
import { businessIdOf, idOfUuid, inTransaction } from "./reference_sql.js";

const OF_BUSINESS = `pm.deleted_at IS NULL AND p.business_id = ${businessIdOf("$1")}`;

interface ProductMediaRow {
  id: string;
  product_id: string;
  mime_type: string;
  created_at: Date;
  source_operation_id: string;
}

/** Fotos y videos de productos: la fila en PostgreSQL y el archivo en el volumen de medios. */
export class PostgresProductMediaRepository implements ProductMediaRepository {
  constructor(
    private readonly pool: Pool,
    private readonly businessId: string,
    private readonly files: MediaFileStore,
    private readonly logger: Logger,
  ) {}

  async add(media: ProductMedia): Promise<boolean> {
    // El archivo se escribe dentro de la transacción: si falla, la fila no queda sin archivo.
    return inTransaction(this.pool, async (client) => {
      const result = await client.query(
        `INSERT INTO product_media (uuid, product_id, mime_type, created_at, source_operation_id)
         VALUES ($1, ${idOfUuid("product", "$2")}, $3, $4, $5) ON CONFLICT DO NOTHING`,
        [media.id, media.productId, media.mimeType, media.createdAt, media.sourceMessageId],
      );
      if (result.rowCount !== 1) {
        return false;
      }
      await this.files.write(media.id, media.data);
      return true;
    });
  }

  async listFor(productId: string): Promise<ProductMedia[]> {
    const result = await this.pool.query<ProductMediaRow>(
      `SELECT pm.uuid AS id, p.uuid AS product_id, pm.mime_type, pm.created_at, pm.source_operation_id
       FROM product_media pm JOIN product p ON p.id = pm.product_id
       WHERE ${OF_BUSINESS} AND p.uuid = $2 ORDER BY pm.created_at, pm.id`,
      [this.businessId, productId],
    );
    const media: ProductMedia[] = [];
    for (const row of result.rows) {
      const data = await this.files.read(row.id);
      if (!data) {
        this.logger.warn("Product media file missing", { mediaId: row.id });
        continue;
      }
      media.push(new ProductMedia({
        id: row.id, productId: row.product_id, mimeType: row.mime_type, data, createdAt: row.created_at,
        sourceMessageId: row.source_operation_id,
      }));
    }
    return media;
  }

  async countByProduct(): Promise<Map<string, number>> {
    const result = await this.pool.query<{ product_id: string; total: number }>(
      `SELECT p.uuid AS product_id, count(*)::int AS total
       FROM product_media pm JOIN product p ON p.id = pm.product_id
       WHERE ${OF_BUSINESS} GROUP BY p.uuid`,
      [this.businessId],
    );
    return new Map(result.rows.map((row) => [row.product_id, row.total]));
  }

  /** Borrado lógico: las filas quedan con `deleted_at` (y su archivo, por si hay que recuperarlo). */
  async removeAllFor(productId: string): Promise<number> {
    const result = await this.pool.query(
      `UPDATE product_media pm SET deleted_at = now(), active = false
       FROM product p
       WHERE p.id = pm.product_id AND ${OF_BUSINESS} AND p.uuid = $2`,
      [this.businessId, productId],
    );
    return result.rowCount ?? 0;
  }
}
