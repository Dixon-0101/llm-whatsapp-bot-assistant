import type { Currency } from "./currency.js";
import { DomainError } from "./domain_error.js";

/** Se intentó operar montos de monedas distintas sin conversión explícita. */
export class CurrencyMismatch extends DomainError {
  constructor(left: Currency, right: Currency) {
    super(`Cannot combine ${left} with ${right}`);
  }
}
