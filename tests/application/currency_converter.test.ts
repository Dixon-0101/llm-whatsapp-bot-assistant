import { describe, expect, it } from "vitest";
import { CurrencyConverter } from "../../src/application/rates/currency_converter.js";
import { Currency } from "../../src/domain/currency.js";
import { Money } from "../../src/domain/money.js";
import { FixedExchangeRates } from "../fakes/fixed_exchange_rates.js";

const converter = (rates = new FixedExchangeRates()) => new CurrencyConverter(rates);
const money = (amount: string, currency: Currency) => Money.parsePositive(amount, currency);

describe("CurrencyConverter", () => {
  it("dollars → bolívares with the rounded BCV rate", async () => {
    const result = await converter().convert(money("8", Currency.USD), Currency.VES);
    expect(result.converted.toDecimalText()).toBe("7350.16");
    expect(result.rates.map((rate) => rate.toText())).toEqual(["918.77"]);
    expect(result.valueDate).toBe("2026-11-20");
  });

  it("bolívares → dollars dividing by the rounded rate", async () => {
    expect((await converter().convert(money("1000", Currency.VES), Currency.USD)).converted.toDecimalText()).toBe("1.09");
  });

  it("euros → dollars through bolívares, with both rounded rates", async () => {
    const result = await converter().convert(money("10", Currency.EUR), Currency.USD);
    expect(result.converted.toDecimalText()).toBe("10.98");
    expect(result.rates.map((rate) => `${rate.currency} ${rate.toText()}`)).toEqual(["EUR 1009.07", "USD 918.77"]);
  });

  it("asks for the rate of the payment day", async () => {
    const rates = new FixedExchangeRates();
    await converter(rates).convert(money("400", Currency.VES), Currency.USD, "2026-11-20");
    expect(rates.requests).toEqual([{ currency: Currency.USD, on: "2026-11-20" }]);
  });

  it("does not ask for rates when the currency does not change", async () => {
    const rates = new FixedExchangeRates();
    expect((await converter(rates).convert(money("5", Currency.USD), Currency.USD)).converted.toDecimalText()).toBe("5.00");
    expect(rates.requests).toEqual([]);
  });
});
