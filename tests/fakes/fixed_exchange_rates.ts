import type { DatedBolivarRate } from "../../src/application/ports/dated_bolivar_rate.js";
import type { ExchangeRates } from "../../src/application/ports/exchange_rates.js";
import { BolivarRate } from "../../src/domain/bolivar_rate.js";
import { Currency } from "../../src/domain/currency.js";
import { ExchangeRateUnavailable } from "../../src/application/errors/exchange_rate_unavailable.js";

const BCV_20_NOV: Partial<Record<Currency, string>> = { [Currency.USD]: "918.7662", [Currency.EUR]: "1009.07172979" };

/** Tasas falsas (bolívares por unidad, tasa completa como la da la API), o el error indicado. */
export class FixedExchangeRates implements ExchangeRates {
  readonly requests: { currency: Currency; on?: string }[] = [];

  constructor(private readonly rates: Partial<Record<Currency, string>> | Error = BCV_20_NOV) {}

  async bolivarRate(currency: Currency, on?: string): Promise<DatedBolivarRate> {
    this.requests.push({ currency, on });
    if (this.rates instanceof Error) {
      throw this.rates;
    }
    const rate = this.rates[currency];
    if (!rate) {
      throw new ExchangeRateUnavailable(`no rate for ${currency}`);
    }
    return { rate: BolivarRate.fromText(currency, rate), valueDate: "2026-11-20" };
  }
}
