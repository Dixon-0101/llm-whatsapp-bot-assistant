import type { ItemizedSale } from "../../src/application/catalog/itemized_sale.js";
import type { CancelledSale, ItemizedSaleStore } from "../../src/application/ports/itemized_sale_store.js";
import type { LedgerEntry } from "../../src/domain/ledger_entry.js";
import { InsufficientStock } from "../../src/domain/insufficient_stock.js";
import type { InMemoryLedgerRepository } from "./in_memory_ledger_repository.js";
import type { InMemoryProductRepository } from "./in_memory_product_repository.js";

/** Venta por productos en memoria: comprueba todo antes de cambiar nada (todo o nada, como la transacción). */
export class InMemoryItemizedSaleStore implements ItemizedSaleStore {
  readonly items: { entryId: string; productId: string; quantity: number }[] = [];

  constructor(
    private readonly ledger: InMemoryLedgerRepository,
    private readonly products: InMemoryProductRepository,
  ) {}

  async record(sale: ItemizedSale): Promise<boolean> {
    const existing = await this.ledger.allEntries();
    if (sale.entries.some(({ entry }) => existing.some((e) => e.sourceMessageId === entry.sourceMessageId))) {
      return false;
    }
    for (const { lines } of sale.entries) {
      for (const line of lines) {
        const stock = this.products.get(line.product.id).stock;
        if (stock !== null && stock < line.quantity) {
          throw new InsufficientStock(line.product.name.value, stock);
        }
      }
    }
    for (const { entry, lines } of sale.entries) {
      await this.ledger.record(entry);
      for (const line of lines) {
        this.items.push({ entryId: entry.id, productId: line.product.id, quantity: line.quantity });
        const stock = this.products.get(line.product.id).stock;
        if (stock !== null) {
          this.products.setStock(line.product.id, stock - line.quantity);
        }
      }
    }
    return true;
  }

  async cancel(sale: LedgerEntry, cancellation: LedgerEntry): Promise<CancelledSale> {
    const already = (await this.ledger.allEntries()).some((entry) => entry.cancelsEntryId === sale.id);
    if (already || !(await this.ledger.record(cancellation))) {
      return { cancelled: false, restocked: [] };
    }
    const restocked: { productName: string; quantity: number }[] = [];
    for (const item of this.items.filter((candidate) => candidate.entryId === sale.id)) {
      const product = this.products.get(item.productId);
      if (product.stock !== null) {
        this.products.setStock(item.productId, product.stock + item.quantity);
        restocked.push({ productName: product.name.value, quantity: item.quantity });
      }
    }
    return { cancelled: true, restocked };
  }
}
