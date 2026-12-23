import type { Currency } from "../../domain/currency.js";
import { InvalidMoney } from "../../domain/invalid_money.js";
import { Money } from "../../domain/money.js";
import type { ParsedAmount } from "./parsed_amount.js";

// Símbolo pegado al número: "$15", "15$", "€20", "300bs".
const AMOUNT_WITH_SYMBOL = /^(\D*?)(\d[\d.,]*)(\D*)$/;
const DIACRITICS = /\p{M}/gu;

/**
 * Lee el monto y la moneda de los argumentos: "15", "15 usd", "$15", "300 bs", "20€".
 * Sin moneda, usa la moneda por defecto del comercio.
 */
export class AmountParser {
  private readonly aliases: ReadonlyMap<string, Currency>;

  constructor(
    aliases: ReadonlyMap<string, Currency>,
    private readonly defaultCurrency: Currency,
  ) {
    this.aliases = new Map([...aliases].map(([alias, currency]) => [normalize(alias), currency]));
  }

  parse(args: readonly string[]): ParsedAmount {
    const [amountToken = "", nextToken, ...others] = args;
    const match = AMOUNT_WITH_SYMBOL.exec(amountToken);
    if (!match) {
      throw new InvalidMoney("missing amount");
    }
    const [, prefix, number, suffix] = match;
    const attached = this.currencyOf(prefix) ?? this.currencyOf(suffix);
    if ((prefix || suffix) && !attached) {
      throw new InvalidMoney("unknown currency symbol");
    }
    const separate = attached ? undefined : this.currencyOf(nextToken);
    const currency = attached ?? separate ?? this.defaultCurrency;
    const rest = separate || nextToken === undefined ? others : [nextToken, ...others];
    return { money: Money.parsePositive(number, currency), rest };
  }

  private currencyOf(token: string | undefined): Currency | undefined {
    return token ? this.aliases.get(normalize(token)) : undefined;
  }
}

function normalize(token: string): string {
  return token.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
}
