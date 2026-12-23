import { describe, expect, it } from "vitest";
import { AmountParser } from "../../src/application/commands/amount_parser.js";
import { CURRENCY_ALIASES } from "../../src/config/currencies.js";
import { Currency } from "../../src/domain/currency.js";
import { InvalidMoney } from "../../src/domain/invalid_money.js";

const parser = new AmountParser(CURRENCY_ALIASES, Currency.USD);
const parse = (text: string) => {
  const { money, rest } = parser.parse(text.split(" ").filter(Boolean));
  return { amount: `${money.currency}:${money.minorUnits}`, rest: rest.join(" ") };
};

describe("AmountParser", () => {
  it.each([
    ["15", "USD:1500", ""],
    ["15 usd", "USD:1500", ""],
    ["$15", "USD:1500", ""],
    ["15$ productos", "USD:1500", "productos"],
    ["300 bs", "VES:30000", ""],
    ["300bs", "VES:30000", ""],
    ["1.500,50 Bolívares torta", "VES:150050", "torta"],
    ["20€", "EUR:2000", ""],
    ["20 euros dos cremas", "EUR:2000", "dos cremas"],
    ["15 cuadernos", "USD:1500", "cuadernos"],
  ])("reads %j", (text, amount, rest) => {
    expect(parse(text)).toEqual({ amount, rest });
  });

  it.each(["", "productos", "15xyz", "0"])("rejects %j", (text) => {
    expect(() => parse(text)).toThrow(InvalidMoney);
  });
});
