import { Currency } from "../../domain/currency.js";
import type { Money } from "../../domain/money.js";
import type { CurrencyConversion } from "../ports/currency_conversion.js";
import type { DatedBolivarRate } from "../ports/dated_bolivar_rate.js";
import type { ExchangeRates } from "../ports/exchange_rates.js";

/**
 * Convierte montos con la regla del comercio: todo pasa por bolívares con la tasa BCV de dos decimales
 * (dólares → Bs: × tasa; Bs → dólares: ÷ tasa; euros → dólares: a Bs y luego a dólares).
 */
export class CurrencyConverter {
  constructor(private readonly rates: ExchangeRates) {}

  async convert(amount: Money, to: Currency, on?: string): Promise<CurrencyConversion> {
    if (amount.currency === to) {
      return { amount, converted: amount, rates: [], valueDate: on ?? "" };
    }
    const fromRate = amount.currency === Currency.VES ? null : await this.rates.bolivarRate(amount.currency, on);
    const toRate = to === Currency.VES ? null : await this.rates.bolivarRate(to, on);
    const bolivares = fromRate ? fromRate.rate.toBolivares(amount) : amount;
    const converted = toRate ? toRate.rate.fromBolivares(bolivares) : bolivares;
    const used = [fromRate, toRate].filter((rate): rate is DatedBolivarRate => rate !== null);
    return { amount, converted, rates: used.map((rate) => rate.rate), valueDate: used[0].valueDate };
  }
}
