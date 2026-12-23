import { describe, expect, it } from "vitest";
import { CancelSaleTool } from "../../src/application/agent/tools/cancel_sale_tool.js";
import { GiveDiscountTool } from "../../src/application/agent/tools/give_discount_tool.js";
import { CustomerFinder } from "../../src/application/commands/customer_finder.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { OWNER_TEXTS } from "../../src/config/owner_texts.js";
import { DebtStatement } from "../../src/domain/debt_statement.js";
import { ProductName } from "../../src/domain/product_name.js";
import { buildCatalogHarness } from "../support/catalog_harness.js";
import { makeDebtTexts, TEST_NOW } from "../support/debt_fixtures_clock.js";

async function setUp() {
  const harness = await buildCatalogHarness();
  await harness.run(harness.tools.upsert, { name: "Cuadernos", price: "1,50", currency: "EUR", stock: 60,
    wholesale_price: "1,25", wholesale_min_quantity: 20 });
  const finder = new CustomerFinder(harness.customers, OWNER_TEXTS.unknownCustomer);
  let ids = 0;
  const cancel = new CancelSaleTool(TOOL_DEFINITIONS.cancelSale, {
    finder, ledger: harness.ledger, store: harness.store, events: harness.events, debtTexts: makeDebtTexts(),
    money: harness.money, now: () => TEST_NOW, newId: () => `cancel-${++ids}`,
  });
  const discount = new GiveDiscountTool(TOOL_DEFINITIONS.giveDiscount, {
    finder, ledger: harness.ledger, events: harness.events, debtTexts: makeDebtTexts(), money: harness.money,
    currencies: new Set(["USD", "VES", "EUR"]), now: () => TEST_NOW, newId: () => `discount-${++ids}`,
  });
  const owed = async () => DebtStatement.fromEntries(await harness.ledger.allEntries()).nonZeroBalances.map((m) => m.toDecimalText());
  const stock = async () => (await harness.products.findByName(ProductName.from("Cuadernos")))?.stock;
  return { ...harness, cancel, discount, owed, stock };
}

describe("Wholesale price", () => {
  it("charges the wholesale price from the minimum quantity, and the list price below it (Marta: 50 at 1,25 €)", async () => {
    const { buy, owed } = await setUp();

    expect(await buy({ items: [{ product: "cuadernos", quantity: 50 }] }))
      .toMatchObject({ recorded: true, items: ["50 × Cuadernos (1,25 euros c/u, al mayor)"], total: "62,50 euros" });
    expect(await buy({ items: [{ product: "cuadernos", quantity: 3 }] }))
      .toMatchObject({ items: ["3 × Cuadernos (1,50 euros c/u)"], total: "4,50 euros" });
    expect(await owed()).toEqual(["67.00"]);
  });

  it("shows the wholesale price in both catalogs, and can be removed", async () => {
    const { run, tools } = await setUp();

    expect((await run(tools.catalog)).products).toEqual([expect.objectContaining({ wholesale: "1,25 euros c/u desde 20 unidades" })]);
    expect((await run(tools.list)).products).toEqual([expect.objectContaining({ wholesale: "1,25 euros c/u desde 20 unidades" })]);
    expect(await run(tools.upsert, { name: "Cuadernos", remove_wholesale: true })).toMatchObject({ wholesale: "sin precio al mayor" });
    expect(await run(tools.upsert, { name: "Cuadernos", wholesale_price: "1", wholesale_min_quantity: 1 })).toMatchObject({ error: expect.stringContaining("wholesale") });
  });
});

describe("Cancel a sale", () => {
  it("returns the debt and the stock, only once", async () => {
    const { buy, run, cancel, owed, stock } = await setUp();
    await buy({ items: [{ product: "cuadernos", quantity: 50 }] });
    expect(await stock()).toBe(10);

    const result = await run(cancel, { nickname: "Maria" });

    expect(result).toMatchObject({ cancelled: "50 × Cuadernos (al mayor)", amount: "€ 62,50", stock_returned: ["50 × Cuadernos"] });
    expect(await stock()).toBe(60);
    expect(await owed()).toEqual([]);
    expect(await run(cancel, { nickname: "Maria" })).toMatchObject({ error: expect.stringContaining("no sale to cancel") });
  });

  it("with several sales, lists them to choose, or cancels the last one", async () => {
    const { buy, run, cancel, owed } = await setUp();
    await buy({ items: [{ product: "cuadernos", quantity: 2 }] });
    await buy({ items: [{ product: "cuadernos", quantity: 4 }] });

    const listed = await run(cancel, { nickname: "Maria" });
    expect(listed).toMatchObject({ error: expect.stringContaining("Which sale"), sales: [expect.anything(), expect.anything()] });

    await run(cancel, { nickname: "Maria", sale_id: "last" });
    expect(await owed()).toEqual(["3.00"]);
  });
});

describe("Give a discount", () => {
  it("lowers the debt in the currency owed, with its reason, never below zero", async () => {
    const { buy, run, discount, owed, ledger } = await setUp();
    await buy({ items: [{ product: "cuadernos", quantity: 10 }] });

    expect(await run(discount, { nickname: "Maria", amount: "2,50", reason: "precio al mayor" }))
      .toMatchObject({ discounted: "€ 2,50", balance: "Maria debe: € 12,50" });
    expect((await ledger.allEntries()).at(-1)).toMatchObject({ kind: "discount", note: "precio al mayor" });
    expect(await run(discount, { nickname: "Maria", amount: "20" })).toMatchObject({ error: expect.stringContaining("more than what") });
    expect(await owed()).toEqual(["12.50"]);
  });
});
