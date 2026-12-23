import type { ProductRepository } from "../../src/application/ports/product_repository.js";
import type { Product } from "../../src/domain/product.js";
import type { ProductName } from "../../src/domain/product_name.js";

/** Catálogo en memoria con las reglas de la base: nombre único, operaciones de stock idempotentes. */
export class InMemoryProductRepository implements ProductRepository {
  readonly products = new Map<string, Product>();
  private readonly operations = new Set<string>();

  async save(product: Product): Promise<void> {
    const stock = this.products.get(product.id)?.stock ?? product.stock;
    this.products.set(product.id, product.with({ stock }));
  }

  async findByName(name: ProductName): Promise<Product | null> {
    for (const key of name.lookupKeys) {
      const found = [...this.products.values()].find((product) => product.name.key === key);
      if (found) {
        return found;
      }
    }
    return null;
  }

  async listActive(): Promise<Product[]> {
    return [...this.products.values()].filter((product) => product.active)
      .sort((left, right) => left.name.key.localeCompare(right.name.key));
  }

  async restock(productId: string, units: number, operationId: string): Promise<number> {
    const product = this.get(productId);
    if (!this.claim(`${operationId}/${productId}`)) {
      return product.stock ?? 0;
    }
    const stock = (product.stock ?? 0) + units;
    this.products.set(productId, product.with({ stock }));
    return stock;
  }

  async count(productId: string, units: number | null, operationId: string): Promise<void> {
    if (this.claim(`${operationId}/${productId}`)) {
      this.products.set(productId, this.get(productId).with({ stock: units }));
    }
  }

  /** Para el almacén de ventas en memoria. */
  setStock(productId: string, stock: number | null): void {
    this.products.set(productId, this.get(productId).with({ stock }));
  }

  get(productId: string): Product {
    const product = this.products.get(productId);
    if (!product) {
      throw new Error(`Unknown product ${productId}`);
    }
    return product;
  }

  private claim(operation: string): boolean {
    if (this.operations.has(operation)) {
      return false;
    }
    this.operations.add(operation);
    return true;
  }
}
