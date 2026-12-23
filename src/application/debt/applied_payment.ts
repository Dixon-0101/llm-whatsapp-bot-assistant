import type { Money } from "../../domain/money.js";
import type { CurrencyConversion } from "../ports/currency_conversion.js";

/** Cómo quedó registrado un pago. */
export interface AppliedPayment {
  // Lo que pagó el cliente (p. ej. Bs 400,00).
  readonly paid: Money;
  // Lo que se descontó de la deuda (p. ej. $ 0,44); igual a `paid` si no hubo conversión.
  readonly recorded: Money;
  // La conversión usada, si el pago fue en otra moneda que la de la deuda.
  readonly conversion: CurrencyConversion | null;
  // false si ese mismo pago ya estaba registrado (mismo mensaje procesado dos veces).
  readonly isNew: boolean;
}
