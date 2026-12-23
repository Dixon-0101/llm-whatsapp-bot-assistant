import type { Money } from "../../domain/money.js";

export interface ParsedAmount {
  readonly money: Money;
  // Argumentos que quedan después del monto y la moneda (p. ej. la descripción).
  readonly rest: readonly string[];
}
