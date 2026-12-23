import type { BolivarRate } from "../../domain/bolivar_rate.js";
import type { Currency } from "../../domain/currency.js";
import type { Money } from "../../domain/money.js";

const FRACTION_DIGITS = 2;
const RATE_FRACTION_DIGITS = 2;

/** Muestra montos como los lee la gente en Venezuela: "$ 1.500,50", "Bs 320,00". */
export class MoneyFormatter {
  private readonly numbers: Intl.NumberFormat;
  private readonly rates: Intl.NumberFormat;

  constructor(
    private readonly symbols: Readonly<Record<Currency, string>>,
    locale: string,
  ) {
    this.numbers = new Intl.NumberFormat(locale, {
      minimumFractionDigits: FRACTION_DIGITS,
      maximumFractionDigits: FRACTION_DIGITS,
    });
    this.rates = new Intl.NumberFormat(locale, {
      minimumFractionDigits: RATE_FRACTION_DIGITS,
      maximumFractionDigits: RATE_FRACTION_DIGITS,
    });
  }

  /** Una tasa como la lee la gente: "918.77" → "918,77". */
  formatRate(rate: string): string {
    return this.rates.format(Number(rate));
  }

  /** "1 USD = 918,77 Bs" (y la segunda tasa si la conversión cruzó por bolívares). */
  formatBolivarRates(rates: readonly BolivarRate[]): string {
    return rates.map((rate) => `1 ${rate.currency} = ${this.formatRate(rate.toText())} Bs`).join(" · ");
  }

  /** Siempre en positivo: quien llama decide si es deuda o saldo a favor. */
  formatAbsolute(money: Money): string {
    return `${this.symbols[money.currency]} ${this.formatNumber(money)}`;
  }

  /** Solo el número, en positivo y sin símbolo: "1.500,50". */
  formatNumber(money: Money): string {
    return this.numbers.format(Math.abs(money.toDisplayNumber()));
  }
}
