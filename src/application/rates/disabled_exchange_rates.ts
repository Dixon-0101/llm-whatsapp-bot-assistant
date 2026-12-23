import { ExchangeRateUnavailable } from "../errors/exchange_rate_unavailable.js";
import type { DatedBolivarRate } from "../ports/dated_bolivar_rate.js";
import type { ExchangeRates } from "../ports/exchange_rates.js";

/** Objeto nulo: sin RATES_API_URL, la asistente dice que ahora no puede convertir (nunca inventa una tasa). */
export class DisabledExchangeRates implements ExchangeRates {
  async bolivarRate(): Promise<DatedBolivarRate> {
    throw new ExchangeRateUnavailable("rates API is not configured");
  }
}
