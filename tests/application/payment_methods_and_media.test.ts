import { describe, expect, it } from "vitest";
import { ToolBoxFactory } from "../../src/application/agent/tool_box_factory.js";
import { AddProductMediaTool } from "../../src/application/agent/tools/catalog/add_product_media_tool.js";
import { CustomerCatalogTool } from "../../src/application/agent/tools/catalog/customer_catalog_tool.js";
import { RemoveProductMediaTool } from "../../src/application/agent/tools/catalog/remove_product_media_tool.js";
import { ShowProductMediaTool } from "../../src/application/agent/tools/catalog/show_product_media_tool.js";
import { formatAccount, formatIdDocument, formatPhone, PaymentMethodsText } from "../../src/application/payment_methods/payment_methods_text.js";
import { BankDirectory } from "../../src/application/payment_methods/bank_directory.js";
import { VENEZUELAN_BANKS } from "../support/venezuelan_banks.js";
import { ListPaymentMethodsTool } from "../../src/application/agent/tools/payment_methods/list_payment_methods_tool.js";
import { RemovePaymentMethodTool } from "../../src/application/agent/tools/payment_methods/remove_payment_method_tool.js";
import { UpsertPaymentMethodTool } from "../../src/application/agent/tools/payment_methods/upsert_payment_method_tool.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { CURRENCY_NAMES } from "../../src/config/currencies.js";
import { PAYMENT_METHOD_KIND_NAMES, PAYMENT_METHODS_TEXTS, PRODUCT_MEDIA_CAPTION } from "../../src/config/messages.js";
import { IncomingMessage } from "../../src/domain/incoming_message.js";
import { Currency } from "../../src/domain/currency.js";
import { PaymentMethod } from "../../src/domain/payment_method.js";
import { PaymentMethodKind } from "../../src/domain/payment_method_kind.js";
import { FixedExchangeRates } from "../fakes/fixed_exchange_rates.js";
import { InMemoryPaymentMethodRepository } from "../fakes/in_memory_payment_method_repository.js";
import { InMemoryProductMediaRepository } from "../fakes/in_memory_product_media_repository.js";
import { RecordingMessageSender } from "../fakes/recording_message_sender.js";
import { buildCatalogHarness, CUSTOMER_PHONE, LOW_STOCK } from "../support/catalog_harness.js";
import { TEST_NOW } from "../support/debt_fixtures_clock.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";
import { OWNER_PHONE } from "../support/owner_harness.js";

describe("Payment methods", () => {
  async function setUp() {
    const methods = new InMemoryPaymentMethodRepository();
    const text = new PaymentMethodsText(PAYMENT_METHODS_TEXTS, CURRENCY_NAMES);
    let ids = 0;
    return {
      methods,
      upsert: new UpsertPaymentMethodTool(TOOL_DEFINITIONS.upsertPaymentMethod, methods, PAYMENT_METHOD_KIND_NAMES, text,
        new BankDirectory(VENEZUELAN_BANKS), () => `pm-${++ids}`),
      remove: new RemovePaymentMethodTool(TOOL_DEFINITIONS.removePaymentMethod, methods, PAYMENT_METHOD_KIND_NAMES),
      list: new ListPaymentMethodsTool(TOOL_DEFINITIONS.listPaymentMethods, methods, text),
    };
  }

  it("formats them in code, grouped by kind, one clean line each, with phones and IDs always alike", async () => {
    const { upsert, list } = await setUp();
    await upsert.execute({ kind: "pago_movil", bank: "Banesco", bank_code: "0134", phone: "04145550101", id_document: "11222333" });
    await upsert.execute({ kind: "pago_movil", bank: "Venezuela", phone: "+58 412 5550202", id_document: "v-44.555.666" });
    await upsert.execute({ kind: "zelle", email: "pagos@ejemplo.com", holder: "Ana" });
    await upsert.execute({ kind: "cash", currency: "USD" });

    expect((await list.execute()).formatted).toBe([
      "📲 *Pago Móvil*",
      "• Banesco (0134): 0414-5550101 · C.I. 11.222.333",
      "• Venezuela (0102): 0412-5550202 · C.I. V-44.555.666",
      "",
      "💵 *Zelle*",
      "• pagos@ejemplo.com · a nombre de Ana",
      "",
      "💵 *Efectivo*",
      "• en persona · en dólares",
    ].join("\n"));
  });

  it("keeps only the fields of each kind and never shows the same data twice", async () => {
    const { upsert, list } = await setUp();

    await upsert.execute({ kind: "pago_movil", bank: "Venezuela", phone: "04125550202", account: "04125550202", id_document: "44555666" });
    await upsert.execute({ kind: "zelle", email: "viejo@ejemplo.com", bank: "Banesco" });
    expect(await upsert.execute({ kind: "zelle", email: "pagos@ejemplo.com", holder: "Ana" })).toMatchObject({ created: false, name: "Zelle" });

    expect((await list.execute()).formatted).toBe([
      "📲 *Pago Móvil*",
      "• Venezuela (0102): 0412-5550202 · C.I. 44.555.666",
      "",
      "💵 *Zelle*",
      "• pagos@ejemplo.com · a nombre de Ana",
    ].join("\n"));
  });

  it("one per kind and bank: saying it again updates it; the owner can remove it", async () => {
    const { upsert, remove, list, methods } = await setUp();
    await upsert.execute({ kind: "pago_movil", bank: "Banesco", phone: "04145550101", id_document: "11222333" });

    expect(await upsert.execute({ kind: "pago_movil", bank: "banesco", phone: "04141234567", id_document: "11222333" }))
      .toMatchObject({ created: false, customers_will_see: "📲 *Pago Móvil*\n• Banesco (0134): 0414-1234567 · C.I. 11.222.333" });
    expect(methods.methods.size).toBe(1);
    expect(await remove.execute({ kind: "pago_movil", bank: "Banesco" })).toEqual({ removed: ["Pago Móvil Banesco"], still_active: 0 });
    expect(await remove.execute({ kind: "zelle" })).toMatchObject({ error: expect.any(String) });
    expect(await list.execute()).toEqual({ formatted: null, note: "No payment methods are configured: do not invent any." });
  });

  it("a method dictated again by fields replaces the old free-text one with the same name", async () => {
    const { upsert, list, methods } = await setUp();
    await methods.save(new PaymentMethod({ id: "old", kind: PaymentMethodKind.OTHER, name: "Pago Móvil Banesco",
      currency: Currency.VES, active: true, notes: "Banco 0134, Teléfono 0414-5550101, C.I. 11222333" }));

    await upsert.execute({ kind: "pago_movil", bank: "Banesco", bank_code: "0134", phone: "04145550101", id_document: "11222333" });

    expect((await list.execute()).formatted).toBe("📲 *Pago Móvil*\n• Banesco (0134): 0414-5550101 · C.I. 11.222.333");
  });

  it("recognizes the bank by name or code and puts its official code; refuses a wrong or unknown one", async () => {
    const { upsert, list } = await setUp();
    const base = { kind: "pago_movil", phone: "04141112233", id_document: "20111222" };

    await upsert.execute({ ...base, bank: "banco de venezuela" });
    await upsert.execute({ ...base, bank_code: "0105" });
    await upsert.execute({ ...base, bank: "BBVA" });
    expect((await list.execute()).formatted).toContain("• Venezuela (0102):");
    expect((await list.execute()).formatted).toContain("• Mercantil (0105):");
    expect((await list.execute()).formatted).toContain("• Provincial (0108):");

    expect(await upsert.execute({ ...base, bank: "Banesco", bank_code: "0102" }))
      .toMatchObject({ error: "The code of Banesco is 0134, not 0102 (0102 is Venezuela). Ask the owner which is right; nothing was saved." });
    expect(await upsert.execute({ ...base, bank: "Banco Inventado" })).toMatchObject({ error: expect.stringContaining("4-digit code") });
    expect(await upsert.execute({ ...base, bank: "Banco Nuevo", bank_code: "0199" })).toMatchObject({ saved: true });
  });

  it("removes the old free-text ones by their name, or all at once, and says clearly when nothing matched", async () => {
    const { upsert, remove, list, methods } = await setUp();
    await methods.save(new PaymentMethod({ id: "old-1", kind: PaymentMethodKind.OTHER, name: "Pago Móvil Venezuela",
      currency: Currency.VES, active: true, notes: "Teléfono: 04125550202" }));
    await methods.save(new PaymentMethod({ id: "old-2", kind: PaymentMethodKind.OTHER, name: "Pago Móvil Banesco",
      currency: Currency.VES, active: true, notes: "Banco 0134" }));
    await upsert.execute({ kind: "zelle", email: "pagos@ejemplo.com" });

    expect(await remove.execute({ kind: "pago_movil", bank: "Venezuela" }))
      .toEqual({ removed: ["Pago Móvil Venezuela"], still_active: 2 });
    expect(await remove.execute({ kind: "pago_movil", bank: "Mercantil" })).toEqual({
      error: "Nothing was removed: no active payment method matches. Retry with a name from this list, or tell the owner.",
      active_methods: ["Pago Móvil Banesco", "Zelle"],
    });
    expect(await remove.execute({ all: true })).toEqual({ removed: ["Pago Móvil Banesco", "Zelle"], still_active: 0 });
    expect((await list.execute()).formatted).toBeNull();
  });

  it("asks for what is missing for that kind instead of saving half a method", async () => {
    const { upsert, methods } = await setUp();

    expect(await upsert.execute({ kind: "pago_movil", bank: "Banesco", phone: "04145550101" }))
      .toMatchObject({ error: expect.stringContaining("idDocument") });
    expect(await upsert.execute({ kind: "zelle" })).toMatchObject({ error: expect.stringContaining("email or phone") });
    expect(await upsert.execute({ kind: "cash" })).toMatchObject({ error: expect.stringContaining("currency") });
    expect(await upsert.execute({ kind: "cheque" })).toMatchObject({ error: expect.stringContaining("kind") });
    expect(methods.methods.size).toBe(0);
  });
});

describe("Payment data formats", () => {
  it.each([["04145550101", "0414-5550101"], ["+58 414 555 0101", "0414-5550101"], ["4145550101", "0414-5550101"], ["0212-5551234", "0212-5551234"]])(
    "phone %s → %s", (raw, expected) => expect(formatPhone(raw)).toBe(expected));
  it.each([["11222333", "11.222.333"], ["V11222333", "V-11.222.333"], ["j-40123456-7", "j-40123456-7"], ["e 1.234.567", "E-1.234.567"]])(
    "document %s → %s", (raw, expected) => expect(formatIdDocument(raw)).toBe(expected));
  it("20-digit accounts are grouped", () => expect(formatAccount("01340000000000000001")).toBe("0134-0000-00-0000000001"));
});

describe("Product photos and videos", () => {
  async function setUp() {
    const harness = await buildCatalogHarness();
    await harness.run(harness.tools.upsert, { name: "Torta de chocolate", price: "12", stock: 5 });
    const media = new InMemoryProductMediaRepository();
    const sender = new RecordingMessageSender();
    const formatting = { money: harness.money, currencyNames: CURRENCY_NAMES };
    let ids = 0;
    return {
      ...harness, media, sender,
      add: new AddProductMediaTool(TOOL_DEFINITIONS.addProductMedia, harness.products, media, 2, () => TEST_NOW, () => `media-${++ids}`),
      show: new ShowProductMediaTool(TOOL_DEFINITIONS.showProductMedia, harness.products, media, sender, formatting, PRODUCT_MEDIA_CAPTION),
      removeMedia: new RemoveProductMediaTool(TOOL_DEFINITIONS.removeProductMedia, harness.products, media),
      catalog: new CustomerCatalogTool(TOOL_DEFINITIONS.customerCatalog, harness.products, new FixedExchangeRates(), formatting, LOW_STOCK, media),
    };
  }
  const photo = (id: string) => new IncomingMessage({ ...makeIncomingMessage("foto de la torta", id, OWNER_PHONE),
    image: { data: new Uint8Array([1, 2]), mimeType: "image/jpeg" } });
  const video = (id: string) => new IncomingMessage({ ...makeIncomingMessage("video de la torta", id, OWNER_PHONE),
    video: { data: new Uint8Array([3]), mimeType: "video/mp4" } });
  const context = (message: IncomingMessage) => ({ message, nextOperationId: () => `${message.id}#1` });

  it("saving only exists when the message carries a photo or a video", async () => {
    const { add } = await setUp();
    const factory = new ToolBoxFactory([add]);

    expect(factory.forMessage(makeIncomingMessage("hola", "T", OWNER_PHONE)).definitions).toEqual([]);
    expect(factory.forMessage(photo("P")).definitions.map((d) => d.name)).toEqual(["add_product_media"]);
    expect(factory.forMessage(video("V")).definitions.map((d) => d.name)).toEqual(["add_product_media"]);
  });

  it("the owner saves photos and videos of a product, once per message and up to the limit", async () => {
    const { add, media } = await setUp();

    expect(await add.execute({ product: "torta de chocolate" }, context(photo("P1")))).toMatchObject({ saved: true, kind: "foto", total: 1 });
    expect(await add.execute({ product: "torta de chocolate" }, context(photo("P1")))).toMatchObject({ saved: false });
    expect(await add.execute({ product: "Torta de chocolate" }, context(video("V1")))).toMatchObject({ saved: true, kind: "video", total: 2 });
    expect(await add.execute({ product: "Torta de chocolate" }, context(photo("P2")))).toMatchObject({ error: expect.stringContaining("maximum") });
    expect(await add.execute({ product: "tortas" }, context(photo("P3")))).toMatchObject({ catalog: expect.any(Array) });
    expect(media.media.map((m) => m.kind)).toEqual(["image", "video"]);
  });

  it("sends them to the customer's chat with name and price, and the catalog says which products have them", async () => {
    const { add, show, sender, catalog } = await setUp();
    await add.execute({ product: "Torta de chocolate" }, context(photo("P1")));
    await add.execute({ product: "Torta de chocolate" }, context(video("V1")));
    const customer = makeIncomingMessage("¿cómo es la torta?", "C1", CUSTOMER_PHONE);

    expect(await show.execute({ product: "tortas de chocolate" }, { message: customer, nextOperationId: () => "x" }))
      .toMatchObject({ sent: 2, product: "Torta de chocolate" });
    expect(sender.sent.map((m) => [m.chatId.value, m.text.value, m.media.map((file) => file.kind)])).toEqual([
      [customer.chatId.value, "📸 Torta de chocolate · 12,00 dólares", ["image", "video"]],
    ]);
    expect((await catalog.execute()).products).toEqual([expect.objectContaining({ name: "Torta de chocolate", has_photos: true })]);
  });

  it("does not resend the same photos to the same chat a moment later, unless explicitly asked", async () => {
    const { add, show, sender } = await setUp();
    await add.execute({ product: "Torta de chocolate" }, context(photo("P1")));
    const customer = makeIncomingMessage("¿solo tienes esa?", "C1", CUSTOMER_PHONE);
    const ask = (args: Record<string, unknown>) => show.execute(args, { message: customer, nextOperationId: () => "x" });

    expect(await ask({ product: "Torta de chocolate" })).toMatchObject({ sent: 1, photos_and_videos: 1 });
    expect(await ask({ product: "Torta de chocolate" })).toMatchObject({ sent: 0, already_sent: true, photos_and_videos: 1 });
    expect(await ask({ product: "Torta de chocolate", resend: true })).toMatchObject({ sent: 1 });
    expect(sender.sent).toHaveLength(2);
  });

  it("says when a product has none, and the owner can delete them to replace them", async () => {
    const { add, show, removeMedia, sender } = await setUp();
    await add.execute({ product: "Torta de chocolate" }, context(photo("P1")));

    expect(await removeMedia.execute({ product: "Torta de chocolate" })).toEqual({ removed: 1, product: "Torta de chocolate" });
    expect(await show.execute({ product: "Torta de chocolate" }, context(photo("C")))).toMatchObject({ sent: 0 });
    expect(sender.sent).toEqual([]);
  });
});
