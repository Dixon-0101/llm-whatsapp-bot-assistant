import type { Product } from "../../domain/product.js";
import type { ProductName } from "../../domain/product_name.js";

/** Catálogo de UN comercio (la implementación ya viene acotada a su `business_id`). */
export interface ProductRepository {
  /** Crea o actualiza el producto (precio, activo). El stock solo cambia con `restock`, `count` o una venta. */
  save(product: Product): Promise<void>;
  /** Por nombre, esté activo o no (para reactivar uno quitado). */
  findByName(name: ProductName): Promise<Product | null>;
  listActive(): Promise<Product[]>;
  /** Suma unidades (llegó mercancía). Idempotente por `operationId`. Devuelve el stock nuevo. */
  restock(productId: string, units: number, operationId: string): Promise<number>;
  /** Fija el stock exacto (conteo físico) o lo quita (null = sin control). Idempotente por `operationId`. */
  count(productId: string, units: number | null, operationId: string): Promise<void>;
}
