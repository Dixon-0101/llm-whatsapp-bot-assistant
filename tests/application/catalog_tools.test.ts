import { describe, expect, it } from "vitest";
import { ExchangeRateUnavailable } from "../../src/application/errors/exchange_rate_unavailable.js";
import { DebtStatement } from "../../src/domain/debt_statement.js";
import { ProductName } from "../../src/domain/product_name.js";
import { FixedExchangeRates } from "../fakes/fixed_exchange_rates.js";
import { buildCatalogHarness } from "../support/catalog_harness.js";
import { OWNER_PHONE } from "../support/owner_harness.js";

async function withCatalog() {
  const harness = await buildCatalogHarness();
  const { run, tools } = harness;
  await run(tools.upsert, { name: "Cuadernos", price: "1,50", stock: 20 });
  await run(tools.upsert, { name: "Torta de chocolate", price: "12" });
  await run(tools.upsert, { name: "Café", price: "300", currency: "VES", stock: 4 });
  return harness;
}

describe("Catalog management (owner)", () => {
  it("adds products with price in their currency and optional stock", async () => {
    const { run, tools } = await withCatalog();
    expect(await run(tools.list)).toEqual({ products: [
      { name: "Café", price: "300,00 bolívares", stock: 4, description: "sin descripción" },
      { name: "Cuadernos", price: "1,50 dólares", stock: 20, description: "sin descripción" },
      { name: "Torta de chocolate", price: "12,00 dólares", stock: "sin control de stock", description: "sin descripción" },
    ] });
  });

  it("updates the price of an existing product, whatever the case or accents", async () => {
    const { run, tools, products } = await withCatalog();
    const result = await run(tools.upsert, { name: "TORTA DE CHOCOLATE", price: "13,50" });
    expect(result).toMatchObject({ saved: true, created: false, price: "13,50 dólares" });
    expect(products.products.size).toBe(3);
  });

  it("adds arriving units and sets the exact count, each operation only once", async () => {
    const { run, tools } = await withCatalog();
    expect(await run(tools.restock, { name: "cuadernos", quantity: 10 }, "OP-R")).toEqual({ name: "Cuadernos", added: 10, stock: 30 });
    expect((await run(tools.restock, { name: "cuadernos", quantity: 10 }, "OP-R")).stock).toBe(30);
    expect(await run(tools.count, { name: "Cuadernos", quantity: 7 })).toEqual({ name: "Cuadernos", stock: 7 });
    expect(await run(tools.count, { name: "Cuadernos", untracked: true })).toEqual({ name: "Cuadernos", stock: "sin control de stock" });
  });

  it("gives the catalog to the model when a name does not match, so it can retry with the exact one", async () => {
    const { run, tools } = await withCatalog();
    const result = await run(tools.restock, { name: "tortas", quantity: 10 });
    expect(result.error).toContain("exact name");
    expect(result.catalog).toEqual(["Café", "Cuadernos", "Torta de chocolate"]);
  });

  it("removes a product and reactivates it when added again", async () => {
    const { run, tools } = await withCatalog();
    expect(await run(tools.remove, { name: "Café" })).toEqual({ removed: "Café" });
    expect(((await run(tools.list)).products as unknown[]).length).toBe(2);
    expect(await run(tools.upsert, { name: "café", price: "350", currency: "VES" })).toMatchObject({ created: false });
    expect(((await run(tools.list)).products as unknown[]).length).toBe(3);
  });

  it.each([
    [{ name: "Brownie", price: "uno" }],
    [{ name: "B", price: "2" }],
    [{ name: "Brownie", price: "2", stock: -1 }],
    [{ name: "Brownie", price: "2", stock: 1.5 }],
  ])("rejects invalid product data %o", async (args) => {
    const { run, tools } = await withCatalog();
    expect((await run(tools.upsert, args)).error).toBeDefined();
  });
});

describe("Sales from the catalog", () => {
  it("computes the total from catalog prices, deducts stock and updates the debt", async () => {
    const { run, tools, products, ledger, customers } = await withCatalog();

    const result = await run(tools.sale, { nickname: "Maria", items: [
      { product: "cuadernos", quantity: 2 }, { product: "Torta de chocolate", quantity: 1 },
    ] });

    expect(result).toEqual({
      recorded: [
        "2 × Cuadernos (1,50 dólares c/u) = 3,00 dólares",
        "1 × Torta de chocolate (12,00 dólares c/u) = 12,00 dólares",
      ],
      total: "15,00 dólares",
      balance: "Maria debe: $ 15,00",
      low_stock: [],
    });
    expect([...products.products.values()].find((p) => p.name.value === "Cuadernos")?.stock).toBe(18);
    const maria = (await customers.listAll())[0];
    expect(DebtStatement.fromEntries(await ledger.entriesFor(maria.id)).fingerprint).toBe("USD:1500");
  });

  it("records one movement per currency when the products have different currencies", async () => {
    const { run, tools, ledger } = await withCatalog();
    const result = await run(tools.sale, { nickname: "Maria", items: [
      { product: "Cuadernos", quantity: 1 }, { product: "Café", quantity: 2 },
    ] });
    expect(result.total).toBe("1,50 dólares + 600,00 bolívares");
    expect((await ledger.allEntries()).filter((e) => e.kind === "sale").map((e) => e.description))
      .toEqual(["1 × Cuadernos", "2 × Café"]);
  });

  it("records nothing when a product lacks stock, and says how many are left", async () => {
    const { run, tools, ledger, products } = await withCatalog();
    const result = await run(tools.sale, { nickname: "Maria", items: [
      { product: "Cuadernos", quantity: 2 }, { product: "Café", quantity: 5 },
    ] });
    expect(result.error).toBe("Only 4 left of Café. Nothing was recorded.");
    expect((await ledger.allEntries()).filter((e) => e.kind === "sale")).toEqual([]);
    expect([...products.products.values()].find((p) => p.name.value === "Cuadernos")?.stock).toBe(20);
  });

  it("warns about low stock after the sale", async () => {
    const { run, tools } = await withCatalog();
    const result = await run(tools.sale, { nickname: "Maria", items: [{ product: "Café", quantity: 2 }] });
    expect(result.low_stock).toEqual(["Café: quedan 2"]);
  });

  it("does not sell a product that is not in the catalog, and lists the catalog to the model", async () => {
    const { run, tools } = await withCatalog();
    const result = await run(tools.sale, { nickname: "Maria", items: [{ product: "Brownie", quantity: 1 }] });
    expect(result.error).toContain("\"Brownie\" is not in the catalog");
    expect(result.catalog).toEqual(["Café", "Cuadernos", "Torta de chocolate"]);
  });

  it("merges repeated products and never records the same sale twice", async () => {
    const { run, tools, products } = await withCatalog();
    const args = { nickname: "Maria", items: [{ product: "Café", quantity: 1 }, { product: "café", quantity: 1 }] };
    await run(tools.sale, args, "SAME");
    expect((await run(tools.sale, args, "SAME")).result).toBe("This sale was already recorded.");
    expect([...products.products.values()].find((p) => p.name.value === "Café")?.stock).toBe(2);
  });

  it.each([[[]], [[{ product: "Café", quantity: 0 }]], [[{ product: "Café", quantity: 1.5 }]]])(
    "rejects empty or invalid items", async (items) => {
      const { run, tools } = await withCatalog();
      const result = await run(tools.sale, { nickname: "Maria", items });
      expect(result.error ?? result.result).toBeDefined();
    },
  );
});

describe("Product descriptions", () => {
  it("the owner dictates a description (price not needed for an existing product); customers see it, never invented", async () => {
    const { run, tools } = await withCatalog();

    expect(await run(tools.upsert, { name: "cuadernos", description: "Cuadernos de tapa dura, 100 hojas." }))
      .toMatchObject({ saved: true, created: false, price: "1,50 dólares", description: "Cuadernos de tapa dura, 100 hojas." });
    await run(tools.upsert, { name: "Cuadernos", price: "2" });

    const catalog = (await run(tools.catalog)).products as Record<string, unknown>[];
    expect(catalog.find((p) => p.name === "Cuadernos")).toMatchObject({ price: "2,00 dólares", description: "Cuadernos de tapa dura, 100 hojas." });
    expect(String(catalog.find((p) => p.name === "Café")?.description)).toContain("NONE");
    expect(await run(tools.upsert, { name: "Brownie" })).toMatchObject({ error: expect.stringContaining("needs its price") });
  });
});

describe("Singular and plural", () => {
  it("finds a product by its plural or singular, merges both in one sale, and never renames it", async () => {
    const { run, tools, products } = await withCatalog();

    expect(await run(tools.sale, { nickname: "Maria", items: [{ product: "cuaderno", quantity: 1 }, { product: "cuadernos", quantity: 2 }] }))
      .toMatchObject({ recorded: ["3 × Cuadernos (1,50 dólares c/u) = 4,50 dólares"] });
    expect(await run(tools.upsert, { name: "Tortas de chocolate", price: "13" })).toMatchObject({ created: false, name: "Torta de chocolate" });
    expect(products.products.size).toBe(3);
  });
});

describe("Catalog for customers", () => {
  it("shows price in its currency and in bolívares, availability and units left", async () => {
    const { run, tools } = await withCatalog();
    await run(tools.count, { name: "Café", quantity: 0 });
    await run(tools.count, { name: "Cuadernos", quantity: 2 });

    expect(await run(tools.catalog)).toEqual({ products: [
      { name: "Café", price: "300,00 bolívares", availability: "agotado", description: expect.stringContaining("NONE") },
      { name: "Cuadernos", price: "1,50 dólares", in_bolivares: "1.378,16 bolívares", availability: "últimas unidades", units_left: 2, description: expect.stringContaining("NONE") },
      { name: "Torta de chocolate", price: "12,00 dólares", in_bolivares: "11.025,24 bolívares", availability: "por encargo", description: expect.stringContaining("NONE") },
    ] });
  });

  it("asks the rate once per currency, not once per product", async () => {
    const rates = new FixedExchangeRates();
    const harness = await buildCatalogHarness(rates);
    await harness.run(harness.tools.upsert, { name: "Productos", price: "1" });
    await harness.run(harness.tools.upsert, { name: "Torta", price: "12" });
    await harness.run(harness.tools.catalog);
    expect(rates.requests).toEqual([{ currency: "USD", on: undefined }]);
  });

  it("still lists prices (without bolívares) when the BCV rate is unavailable", async () => {
    const harness = await buildCatalogHarness(new FixedExchangeRates(new ExchangeRateUnavailable("down")));
    await harness.run(harness.tools.upsert, { name: "Productos", price: "1" });
    expect(await harness.run(harness.tools.catalog)).toEqual({
      products: [{ name: "Productos", price: "1,00 dólares", availability: "por encargo", description: expect.stringContaining("NONE") }],
      note: "BCV rate not available now: give prices only in their currency",
    });
  });
});

describe("Customers buying what is in stock", () => {
  it("records it on their own account right away and tells the owner, without asking her first", async () => {
    const { buy, products, sender, ledger } = await withCatalog();

    const result = await buy({ items: [{ product: "cuadernos", quantity: 3 }], note: "las busca en la tarde; paga en la quincena" });

    expect(result).toEqual({
      recorded: true,
      items: ["3 × Cuadernos (1,50 dólares c/u)"],
      total: "4,50 dólares",
      new_balance: "$ 4,50",
    });
    expect((await products.findByName(ProductName.from("Cuadernos")))?.stock).toBe(17);
    expect((await ledger.allEntries()).filter((entry) => entry.kind === "sale")).toHaveLength(1);
    expect(sender.textsTo(`${OWNER_PHONE}@s.whatsapp.net`)).toEqual([[
      "🛒 *Maria* compró y se lo anoté: 3 × Cuadernos = $ 4,50",
      "📝 las busca en la tarde; paga en la quincena",
      "Ahora debe: $ 4,50",
    ].join("\n")]);
  });

  it("does not record when there is not enough stock, nor products made to order", async () => {
    const { buy, ledger } = await withCatalog();

    expect(String((await buy({ items: [{ product: "Café", quantity: 5 }] })).error)).toContain("Only 4 left of Café");
    expect(String((await buy({ items: [{ product: "Torta de chocolate", quantity: 1 }] })).error)).toContain("Made to order");
    expect((await ledger.allEntries()).filter((entry) => entry.kind === "sale")).toHaveLength(0);
  });

  it("tells the owner when someone asked for more than there is, once per customer and product for a while", async () => {
    const { buy, sender } = await withCatalog();

    await buy({ items: [{ product: "café", quantity: 3 }, { product: "Café", quantity: 3 }] });
    await buy({ items: [{ product: "Café", quantity: 6 }] });

    expect(sender.textsTo(`${OWNER_PHONE}@s.whatsapp.net`)).toEqual([
      "📈 *Maria* pidió 6 × Café y solo quedan 4. No le anoté nada; le ofrecí las que hay.",
    ]);
  });

  it("only for registered customers", async () => {
    const { buy } = await withCatalog();

    expect(String((await buy({ items: [{ product: "Café", quantity: 1 }] }, "584169990000")).error))
      .toContain("not a registered customer");
  });
});
