import type { Currency } from "../../domain/currency.js";
import type { DatedBolivarRate } from "./dated_bolivar_rate.js";

/**
 * Tasas oficiales (hoy: rates_api, tasa BCV vigente según la fecha valor).
 * Lanza `ExchangeRateUnavailable` si no se puede obtener.
 */
export interface ExchangeRates {
  /** Bolívares por 1 unidad de `currency`, vigente hoy o el día `on` (AAAA-MM-DD), ya con dos decimales. */
  bolivarRate(currency: Currency, on?: string): Promise<DatedBolivarRate>;
}
