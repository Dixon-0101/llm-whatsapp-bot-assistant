import type { LedgerEntry } from "../../domain/ledger_entry.js";
import type { ItemizedSale } from "../catalog/itemized_sale.js";

export interface CancelledSale {
  // false si esa venta ya estaba anulada.
  readonly cancelled: boolean;
  // Unidades que volvieron al stock (solo productos con control de stock).
  readonly restocked: readonly { readonly productName: string; readonly quantity: number }[];
}

/**
 * Guarda una venta por productos de forma atómica: los movimientos, el detalle de productos y el descuento de
 * stock, todo o nada. Lanza `InsufficientStock` si no alcanzan las unidades (y no guarda nada).
 */
export interface ItemizedSaleStore {
  /** false si esa venta ya estaba registrada (el mismo mensaje procesado dos veces). */
  record(sale: ItemizedSale): Promise<boolean>;
  /**
   * Anula una venta en una transacción: guarda `cancellation` (enlazada a la venta) y devuelve al stock lo que se
   * vendió por productos. Una venta se anula una sola vez.
   */
  cancel(sale: LedgerEntry, cancellation: LedgerEntry): Promise<CancelledSale>;
}
