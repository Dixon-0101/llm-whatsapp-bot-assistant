import type { LedgerEntry } from "../../domain/ledger_entry.js";
import type { SaleLine } from "./sale_line.js";

/** Una venta por productos, ya calculada: un movimiento por moneda, cada uno con sus productos. */
export interface ItemizedSale {
  readonly entries: readonly { readonly entry: LedgerEntry; readonly lines: readonly SaleLine[] }[];
}
