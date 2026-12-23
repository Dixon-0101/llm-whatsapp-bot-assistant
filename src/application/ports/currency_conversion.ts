import type { BolivarRate } from "../../domain/bolivar_rate.js";
import type { Money } from "../../domain/money.js";

/** Resultado de convertir un monto con la tasa BCV del comercio (dos decimales, regla del 5). */
export interface CurrencyConversion {
  readonly amount: Money;
  readonly converted: Money;
  // Tasas usadas (bolívares por unidad); dos si la conversión cruzó por bolívares (p. ej. EUR → USD).
  readonly rates: readonly BolivarRate[];
  // «Fecha Valor» del BCV de la tasa usada (AAAA-MM-DD).
  readonly valueDate: string;
}
