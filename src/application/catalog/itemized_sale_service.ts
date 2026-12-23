import { randomUUID } from "node:crypto";
import type { Customer } from "../../domain/customer.js";
import { DebtStatement } from "../../domain/debt_statement.js";
import { InsufficientStock } from "../../domain/insufficient_stock.js";
import { LedgerEntry } from "../../domain/ledger_entry.js";
import { LedgerEntryKind } from "../../domain/ledger_entry_kind.js";
import type { Money } from "../../domain/money.js";
import type { Product } from "../../domain/product.js";
import { ProductName } from "../../domain/product_name.js";
import { ProductNotFound } from "../errors/product_not_found.js";
import type { EventBus } from "../events/event_bus.js";
import { EventName } from "../events/event_name.js";
import type { ItemizedSaleStore } from "../ports/itemized_sale_store.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import type { ProductRepository } from "../ports/product_repository.js";
import type { SaleLine } from "./sale_line.js";


export interface SaleItemRequest {
  readonly productName: string;
  readonly quantity: number;
}

export interface ItemizedSaleRequest {
  readonly customer: Customer;
  readonly items: readonly SaleItemRequest[];
  readonly note: string | null;
  readonly operationId: string;
}

export interface ItemizedSaleResult {
  readonly isNew: boolean;
  readonly lines: readonly SaleLine[];
  readonly totals: readonly Money[];
  readonly statement: DebtStatement;
  // Productos que quedaron con pocas unidades (para avisarle a la dueña).
  readonly lowStock: readonly { readonly name: string; readonly stock: number }[];
}

export interface ItemizedSaleDeps {
  readonly products: ProductRepository;
  readonly store: ItemizedSaleStore;
  readonly ledger: LedgerRepository;
  readonly events: EventBus;
  readonly now: () => Date;
  readonly lowStockThreshold: number;
  readonly newId?: () => string;
}

/**
 * Venta por productos: el monto lo calcula el código con los precios del catálogo (nunca el modelo), y el stock
 * se descuenta en la misma transacción. Si los productos tienen monedas distintas, un movimiento por moneda.
 */
export class ItemizedSaleService {
  constructor(private readonly deps: ItemizedSaleDeps) {}

  async record(request: ItemizedSaleRequest): Promise<ItemizedSaleResult> {
    const lines = await this.resolve(request.items);
    const groups = groupByCurrency(lines);
    const isNew = await this.deps.store.record({
      entries: groups.map((group) => ({ entry: this.entry(request, group), lines: group })),
    });
    if (isNew) {
      await this.deps.events.publish(EventName.DEBT_CHANGED, { customerId: request.customer.id });
    }
    return {
      isNew,
      lines,
      totals: groups.map(total),
      statement: DebtStatement.fromEntries(await this.deps.ledger.entriesFor(request.customer.id)),
      lowStock: await this.lowStock(lines),
    };
  }

  // Une cantidades del mismo producto (aunque lo escriban distinto: «cuaderno» y «cuadernos») y comprueba
  // existencia y stock antes de intentar guardar.
  private async resolve(items: readonly SaleItemRequest[]): Promise<SaleLine[]> {
    const quantities = new Map<string, { product: Product; quantity: number }>();
    for (const item of items) {
      const name = ProductName.from(item.productName);
      const product = await this.deps.products.findByName(name);
      if (!product?.active) {
        throw new ProductNotFound(name.value);
      }
      const current = quantities.get(product.id);
      quantities.set(product.id, { product, quantity: (current?.quantity ?? 0) + item.quantity });
    }
    const lines: SaleLine[] = [];
    for (const { product, quantity } of quantities.values()) {
      if (product.stock !== null && product.stock < quantity) {
        throw new InsufficientStock(product.name.value, product.stock);
      }
      // Al mayor si la cantidad llega al mínimo del producto.
      const unitPrice = product.unitPriceFor(quantity);
      lines.push({ product, quantity, unitPrice, total: unitPrice.times(quantity), wholesale: unitPrice !== product.price });
    }
    return lines;
  }

  private entry(request: ItemizedSaleRequest, lines: readonly SaleLine[]): LedgerEntry {
    return new LedgerEntry({
      id: (this.deps.newId ?? randomUUID)(),
      customerId: request.customer.id,
      kind: LedgerEntryKind.SALE,
      amount: total(lines),
      note: request.note || null,
      items: lines.map((line) => ({
        productName: line.product.name.value, quantity: line.quantity, wholesale: line.wholesale === true,
      })),
      createdAt: this.deps.now(),
      // Un movimiento por moneda: cada uno con su id para que la protección contra duplicados no los confunda.
      sourceMessageId: `${request.operationId}/${lines[0].unitPrice.currency}`,
    });
  }

  private async lowStock(lines: readonly SaleLine[]): Promise<{ name: string; stock: number }[]> {
    const low: { name: string; stock: number }[] = [];
    for (const line of lines) {
      const product = await this.deps.products.findByName(line.product.name);
      if (product?.stock !== null && product?.stock !== undefined && product.stock <= this.deps.lowStockThreshold) {
        low.push({ name: product.name.value, stock: product.stock });
      }
    }
    return low;
  }
}

function groupByCurrency(lines: readonly SaleLine[]): SaleLine[][] {
  const groups = new Map<string, SaleLine[]>();
  for (const line of lines) {
    groups.set(line.unitPrice.currency, [...(groups.get(line.unitPrice.currency) ?? []), line]);
  }
  return [...groups.values()];
}

function total(lines: readonly SaleLine[]): Money {
  return lines.slice(1).reduce((sum, line) => sum.add(line.total), lines[0].total);
}
