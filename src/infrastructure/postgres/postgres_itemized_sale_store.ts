import type { Pool, PoolClient } from "pg";
import type { ItemizedSale } from "../../application/catalog/itemized_sale.js";
import type { SaleLine } from "../../application/catalog/sale_line.js";
import type { CancelledSale, ItemizedSaleStore } from "../../application/ports/itemized_sale_store.js";
import { InsufficientStock } from "../../domain/insufficient_stock.js";
import type { LedgerEntry } from "../../domain/ledger_entry.js";
import { insertLedgerEntry } from "./ledger_entry_sql.js";
import { catalogIdOf, idOfUuid } from "./reference_sql.js";

// Si otra transacción retiene un producto más de esto, la venta falla en vez de esperar sin fin.
const LOCK_TIMEOUT = "SET LOCAL lock_timeout = '5s'";

interface LockedProduct {
  id: string;
  name: string;
  stock: number | null;
}

/**
 * Venta por productos en UNA transacción: movimientos, detalle y descuento de stock.
 * Contra ventas simultáneas: primero bloquea las filas de sus productos (`FOR UPDATE`, siempre en el mismo orden para
 * no trabarse con otra venta), comprueba aquí que alcance y recién entonces descuenta. Una segunda venta del mismo
 * producto espera unos milisegundos y ya ve el stock descontado.
 */
export class PostgresItemizedSaleStore implements ItemizedSaleStore {
  constructor(
    private readonly pool: Pool,
    private readonly businessId: string,
  ) {}

  async record(sale: ItemizedSale): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(LOCK_TIMEOUT);
      const isNew = await this.recordAll(client, sale);
      await client.query(isNew ? "COMMIT" : "ROLLBACK");
      return isNew;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async cancel(sale: LedgerEntry, cancellation: LedgerEntry): Promise<CancelledSale> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(LOCK_TIMEOUT);
      // Una venta se anula una sola vez (único por venta y tipo): la segunda no entra y no devuelve stock dos veces.
      if (!(await insertLedgerEntry(client, this.businessId, cancellation))) {
        await client.query("ROLLBACK");
        return { cancelled: false, restocked: [] };
      }
      const items = await client.query<{ product_uuid: string; quantity: number }>(
        `SELECT p.uuid AS product_uuid, s.quantity FROM sale_item s JOIN product p ON p.id = s.product_id
         WHERE s.ledger_entry_id = ${idOfUuid("ledger_entry", "$1")} AND s.deleted_at IS NULL`,
        [sale.id],
      );
      const locked = await this.lock(client, items.rows.map((row) => row.product_uuid));
      const restocked: { productName: string; quantity: number }[] = [];
      for (const item of items.rows) {
        const product = locked.get(item.product_uuid)!;
        if (product.stock !== null) {
          await this.move(client, product, product.stock + item.quantity, item.quantity, "cancellation", cancellation.sourceMessageId);
          restocked.push({ productName: product.name, quantity: item.quantity });
        }
      }
      await client.query("COMMIT");
      return { cancelled: true, restocked };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  private async recordAll(client: PoolClient, sale: ItemizedSale): Promise<boolean> {
    const locked = await this.lock(client, sale.entries.flatMap(({ lines }) => lines.map((line) => line.product.id)));
    for (const { entry, lines } of sale.entries) {
      if (!(await insertLedgerEntry(client, this.businessId, entry))) {
        return false;
      }
      for (const line of lines) {
        await this.recordLine(client, entry, line, locked.get(line.product.id)!);
      }
    }
    return true;
  }

  private async recordLine(client: PoolClient, entry: LedgerEntry, line: SaleLine, product: LockedProduct): Promise<void> {
    await client.query(
      `INSERT INTO sale_item (ledger_entry_id, product_id, quantity, unit_price_minor, wholesale)
       VALUES (${idOfUuid("ledger_entry", "$1")}, $2, $3, $4, $5)`,
      [entry.id, product.id, line.quantity, line.unitPrice.minorUnits, line.wholesale === true],
    );
    if (product.stock === null) {
      return;
    }
    if (product.stock < line.quantity) {
      throw new InsufficientStock(product.name, product.stock);
    }
    await this.move(client, product, product.stock - line.quantity, -line.quantity, "sale", entry.sourceMessageId);
  }

  // Bloquea los productos (ordenados) y devuelve su stock actual, por uuid.
  private async lock(client: PoolClient, productUuids: string[]): Promise<Map<string, LockedProduct>> {
    const result = await client.query<LockedProduct & { uuid: string }>(
      "SELECT uuid, id, name, stock FROM product WHERE uuid = ANY($1::uuid[]) ORDER BY id FOR UPDATE",
      [[...new Set(productUuids)]],
    );
    return new Map(result.rows.map((row) => [row.uuid, { id: row.id, name: row.name, stock: row.stock }]));
  }

  // Cambia el stock y deja su movimiento; `product.stock` queda con el valor nuevo para las líneas siguientes.
  private async move(
    client: PoolClient, product: LockedProduct, stock: number, change: number, reason: string, operationId: string,
  ): Promise<void> {
    await client.query("UPDATE product SET stock = $2, updated_at = now() WHERE id = $1", [product.id, stock]);
    await client.query(
      `INSERT INTO stock_movement (product_id, change, reason_id, operation_id)
       VALUES ($1, $2, ${catalogIdOf("stock_movement_reason", "$3")}, $4)`,
      [product.id, change, reason, operationId],
    );
    product.stock = stock;
  }
}
