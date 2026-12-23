import { describe, expect, it } from "vitest";
import { Currency } from "../../src/domain/currency.js";
import { InvalidProductName } from "../../src/domain/invalid_product_name.js";
import { InvalidQuantity } from "../../src/domain/invalid_quantity.js";
import { Money } from "../../src/domain/money.js";
import { Product } from "../../src/domain/product.js";
import { ProductName } from "../../src/domain/product_name.js";
import { parseUnits } from "../../src/domain/quantity.js";

describe("ProductName", () => {
  it("compares without case, accents or extra spaces", () => {
    expect(ProductName.from("  Café   con Leche ").key).toBe(ProductName.from("cafe con leche").key);
    expect(ProductName.from("  Café   con Leche ").value).toBe("Café con Leche");
  });

  it.each(["", "a", "x".repeat(81)])("rejects %j", (raw) => {
    expect(() => ProductName.from(raw)).toThrow(InvalidProductName);
  });
});

describe("Product availability", () => {
  const product = (stock: number | null, active = true) => new Product({
    id: "p", name: ProductName.from("Torta"), price: Money.parsePositive("12", Currency.USD), stock, active,
  });

  it.each([[null, true, true], [5, true, true], [0, true, false], [5, false, false]])(
    "stock %s, active %s → available %s", (stock, active, available) => {
      expect(product(stock, active).isAvailable).toBe(available);
    },
  );
});

describe("units and price × quantity", () => {
  it("parses whole units", () => {
    expect(parseUnits("3", { allowZero: false })).toBe(3);
    expect(parseUnits(0, { allowZero: true })).toBe(0);
  });

  it.each([["1.5"], ["-1"], ["abc"], [0], [100_001]])("rejects %s as units to sell", (value) => {
    expect(() => parseUnits(value, { allowZero: false })).toThrow(InvalidQuantity);
  });

  it("multiplies money exactly", () => {
    expect(Money.parsePositive("1,50", Currency.USD).times(3).toDecimalText()).toBe("4.50");
  });
});

describe("ProductName.lookupKeys", () => {
  it.each([
    ["Cuadernos", ["cuadernos", "cuaderno"]],
    ["cuaderno", ["cuaderno", "cuadernos"]],
    ["Tortas de chocolate", ["tortas de chocolate", "torta de chocolate"]],
    ["Panes", ["panes", "pan", "pane"]],
  ])("%s → %j (exact first)", (name, keys) => {
    expect(ProductName.from(name).lookupKeys).toEqual(expect.arrayContaining(keys));
    expect(ProductName.from(name).lookupKeys[0]).toBe(keys[0]);
  });
});
