import { describe, expect, it } from "vitest";
import { BolivarRate } from "../../src/domain/bolivar_rate.js";
import { Currency } from "../../src/domain/currency.js";
import { InvalidMoney } from "../../src/domain/invalid_money.js";
import { Money } from "../../src/domain/money.js";

const usd = (rate: string) => BolivarRate.fromText(Currency.USD, rate);

describe("BolivarRate (two decimals, the third decides: rule of 5)", () => {
  it.each([
    ["918.7662000000000000", "918.77"],
    ["918.7649", "918.76"],
    ["918.765", "918.77"],
    ["918.764", "918.76"],
    ["1009.07172979", "1009.07"],
    ["918.995", "919.00"],
    ["918", "918.00"],
  ])("rounds %s to %s", (raw, rounded) => {
    expect(usd(raw).toText()).toBe(rounded);
  });

  it.each(["abc", "-918.77", "0.001"])("rejects %s", (raw) => {
    expect(() => usd(raw)).toThrow(InvalidMoney);
  });

  it("converts dollars to bolívares multiplying by the rounded rate", () => {
    expect(usd("918.7662").toBolivares(Money.parsePositive("8", Currency.USD)).toDecimalText()).toBe("7350.16");
  });

  it("converts bolívares to dollars dividing by the rounded rate, rounding the cent (rule of 5)", () => {
    const rate = usd("918.7662");
    expect(rate.fromBolivares(Money.parsePositive("400", Currency.VES)).toDecimalText()).toBe("0.44");
    expect(rate.fromBolivares(Money.parsePositive("7350,16", Currency.VES)).toDecimalText()).toBe("8.00");
    // 4,594 Bs ÷ 918,77 = 0,0050002… → 0,01 ; 4,59 Bs → 0,004995… → 0,00
    expect(rate.fromBolivares(Money.fromMinorUnits(460, Currency.VES)).toDecimalText()).toBe("0.01");
    expect(rate.fromBolivares(Money.fromMinorUnits(459, Currency.VES)).toDecimalText()).toBe("0.00");
  });

  it("is exact with large amounts (no floating point)", () => {
    const millions = Money.parsePositive("1.234.567,89", Currency.USD);
    expect(usd("918.77").toBolivares(millions).toDecimalText()).toBe("1134283940.30");
  });
});
