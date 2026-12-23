import type { Money } from "../../domain/money.js";
import type { Product } from "../../domain/product.js";

/** Un producto vendido: cuántas unidades y a qué precio (el del catálogo en ese momento, o el al mayor). */
export interface SaleLine {
  readonly product: Product;
  readonly quantity: number;
  readonly unitPrice: Money;
  readonly total: Money;
  // true si se cobró al precio al mayor (llegó a la cantidad mínima).
  readonly wholesale?: boolean;
}
