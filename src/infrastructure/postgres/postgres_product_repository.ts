import type { Pool, PoolClient } from "pg";
import type { ProductRepository } from "../../application/ports/product_repository.js";
import type { Currency } from "../../domain/currency.js";
import { Money } from "../../domain/money.js";
import { Product } from "../../domain/product.js";
import { ProductName } from "../../domain/product_name.js";
import { businessIdOf, catalogIdOf, inTransaction } from "./reference_sql.js";

const SELECT = `SELECT p.uuid AS id, p.name, p.price_minor, cur.code AS currency, p.stock, p.active, p.description,
    p.wholesale_price_minor, p.wholesale_min_quantity
  FROM product p JOIN currency cur ON cur.id = p.currency_id
  WHERE p.business_id = ${businessIdOf("$1")} AND p.deleted_at IS NULL`;

interface ProductRow {
  id: string;
  name: string;
  // pg devuelve bigint como texto.
  price_minor: string;
  currency: Currency;
  stock: number | null;
  active: boolean;
  description: string | null;
  wholesale_price_minor: string | null;
  wholesale_min_quantity: number | null;
}

/**
 * Catálogo e inventario de un comercio en PostgreSQL. Cada cambio de stock deja su movimiento, en la misma
 * transacción y con la fila del producto bloqueada (`FOR UPDATE`) mientras se recalcula.
 */
export class PostgresProductRepository implements ProductRepository {
  constructor(
    private readonly pool: Pool,
    private readonly businessId: string,
  ) {}

  async save(product: Product): Promise<void> {
    await this.pool.query(
      `INSERT INTO product (uuid, business_id, name, name_key, price_minor, currency_id, stock, active, description,
         wholesale_price_minor, wholesale_min_quantity)
       VALUES ($1, ${businessIdOf("$2")}, $3, $4, $5, ${catalogIdOf("currency", "$6")}, $7, $8, $9, $10, $11)
       ON CONFLICT (uuid) DO UPDATE SET
         name = EXCLUDED.name, name_key = EXCLUDED.name_key, price_minor = EXCLUDED.price_minor,
         currency_id = EXCLUDED.currency_id, active = EXCLUDED.active, description = EXCLUDED.description,
         wholesale_price_minor = EXCLUDED.wholesale_price_minor, wholesale_min_quantity = EXCLUDED.wholesale_min_quantity,
         updated_at = now()`,
      [product.id, this.businessId, product.name.value, product.name.key, product.price.minorUnits,
        product.price.currency, product.stock, product.active, product.description,
        product.wholesale?.price.minorUnits ?? null, product.wholesale?.minQuantity ?? null],
    );
  }

  async findByName(name: ProductName): Promise<Product | null> {
    const result = await this.pool.query<ProductRow>(
      `${SELECT} AND p.name_key = ANY($2::text[]) ORDER BY array_position($2::text[], p.name_key), p.active DESC LIMIT 1`,
      [this.businessId, name.lookupKeys],
    );
    return result.rows[0] ? toProduct(result.rows[0]) : null;
  }

  async listActive(): Promise<Product[]> {
    const result = await this.pool.query<ProductRow>(`${SELECT} AND p.active ORDER BY p.name_key`, [this.businessId]);
    return result.rows.map(toProduct);
  }

  async restock(productId: string, units: number, operationId: string): Promise<number> {
    return inTransaction(this.pool, async (client) => {
      const product = await this.lock(client, productId);
      if (!(await this.movement(client, product.id, units, "restock", operationId))) {
        // Esa operación ya se había aplicado: no se suma dos veces la misma mercancía.
        return product.stock ?? 0;
      }
      const stock = (product.stock ?? 0) + units;
      await this.setStock(client, product.id, stock);
      return stock;
    });
  }

  async count(productId: string, units: number | null, operationId: string): Promise<void> {
    await inTransaction(this.pool, async (client) => {
      const product = await this.lock(client, productId);
      const change = (units ?? 0) - (product.stock ?? 0);
      if (change !== 0) {
        await this.movement(client, product.id, change, "count", operationId);
      }
      await this.setStock(client, product.id, units);
    });
  }

  private async lock(client: PoolClient, productId: string): Promise<{ id: string; stock: number | null }> {
    const result = await client.query<{ id: string; stock: number | null }>(
      `SELECT id, stock FROM product WHERE business_id = ${businessIdOf("$1")} AND uuid = $2 FOR UPDATE`,
      [this.businessId, productId],
    );
    if (!result.rows[0]) {
      throw new Error(`Product ${productId} not found`);
    }
    return result.rows[0];
  }

  private async setStock(client: PoolClient, id: string, stock: number | null): Promise<void> {
    await client.query("UPDATE product SET stock = $2, updated_at = now() WHERE id = $1", [id, stock]);
  }

  // Devuelve false si esa operación ya se había aplicado.
  private async movement(client: PoolClient, id: string, change: number, reason: string, operationId: string): Promise<boolean> {
    const result = await client.query(
      `INSERT INTO stock_movement (product_id, change, reason_id, operation_id)
       VALUES ($1, $2, ${catalogIdOf("stock_movement_reason", "$3")}, $4) ON CONFLICT DO NOTHING`,
      [id, change, reason, operationId],
    );
    return result.rowCount === 1;
  }
}

function toProduct(row: ProductRow): Product {
  return new Product({
    id: row.id,
    name: ProductName.from(row.name),
    price: Money.fromMinorUnits(Number(row.price_minor), row.currency),
    stock: row.stock,
    active: row.active,
    description: row.description,
    wholesale: row.wholesale_price_minor !== null && row.wholesale_min_quantity !== null
      ? { price: Money.fromMinorUnits(Number(row.wholesale_price_minor), row.currency), minQuantity: row.wholesale_min_quantity }
      : null,
  });
}
