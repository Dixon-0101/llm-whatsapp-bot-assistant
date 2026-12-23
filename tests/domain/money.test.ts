import { describe, expect, it } from "vitest";
import { Currency } from "../../src/domain/currency.js";
import { CurrencyMismatch } from "../../src/domain/currency_mismatch.js";
import { InvalidMoney } from "../../src/domain/invalid_money.js";
import { Money } from "../../src/domain/money.js";

const usd = (text: string) => Money.parsePositive(text, Currency.USD).minorUnits;

describe("Money", () => {
  it.each([
    ["15", 1500],
    ["15,5", 1550],
    ["15.50", 1550],
    ["1.500", 150_000],
    ["1,500", 150_000],
    ["1.500,75", 150_075],
    ["1,500.75", 150_075],
    ["1500.75", 150_075],
    ["0,10", 10],
    ["15,555", 1_555_500],
  ])("parses %s as %i cents", (text, cents) => {
    expect(usd(text)).toBe(cents);
  });

  it.each(["0", "abc", "-5", "15,5555", "1.50.0", ""])("rejects %s", (text) => {
    expect(() => usd(text)).toThrow(InvalidMoney);
  });

  it("adds and subtracts exactly, without floating point errors", () => {
    const tenCents = Money.parsePositive("0,10", Currency.USD);
    const twentyCents = Money.parsePositive("0,20", Currency.USD);
    expect(tenCents.add(twentyCents).minorUnits).toBe(30);
    expect(tenCents.subtract(twentyCents).minorUnits).toBe(-10);
  });

  it("refuses to mix currencies", () => {
    const dollars = Money.parsePositive("1", Currency.USD);
    const bolivares = Money.parsePositive("1", Currency.VES);
    expect(() => dollars.add(bolivares)).toThrow(CurrencyMismatch);
  });

  it.each([["7350.13", 735_013], ["0.5", 50], ["0", 0], ["12", 1200]])("reads machine decimal %s", (text, cents) => {
    expect(Money.fromDecimalText(text, Currency.VES).minorUnits).toBe(cents);
  });

  it.each(["1.500,00", "-5", "abc", "1.234"])("rejects non-machine decimal %s", (text) => {
    expect(() => Money.fromDecimalText(text, Currency.VES)).toThrow(InvalidMoney);
  });

  it("writes exact machine decimals without floating point", () => {
    expect(Money.parsePositive("8,5", Currency.USD).toDecimalText()).toBe("8.50");
    expect(Money.fromMinorUnits(1, Currency.USD).toDecimalText()).toBe("0.01");
    expect(Money.fromMinorUnits(-1050, Currency.USD).toDecimalText()).toBe("-10.50");
  });
});
