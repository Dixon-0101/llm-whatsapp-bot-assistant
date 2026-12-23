import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DuplicateCustomer } from "../../src/application/errors/duplicate_customer.js";
import { Currency } from "../../src/domain/currency.js";
import { DebtStatement } from "../../src/domain/debt_statement.js";
import { LedgerEntry } from "../../src/domain/ledger_entry.js";
import { LedgerEntryKind } from "../../src/domain/ledger_entry_kind.js";
import { MessageRef } from "../../src/domain/message_ref.js";
import { Money } from "../../src/domain/money.js";
import { Nickname } from "../../src/domain/nickname.js";
import { PaymentEvidence } from "../../src/domain/payment_evidence.js";
import { Reminder, ReminderRequester } from "../../src/domain/reminder.js";
import { PostgresReminderRepository } from "../../src/infrastructure/postgres/postgres_reminder_repository.js";
import { PostgresPaymentMethodRepository } from "../../src/infrastructure/postgres/postgres_payment_method_repository.js";
import { PostgresProductMediaRepository } from "../../src/infrastructure/postgres/postgres_product_media_repository.js";
import { keyOf, PaymentMethod } from "../../src/domain/payment_method.js";
import { PaymentMethodKind } from "../../src/domain/payment_method_kind.js";
import { ProductMedia } from "../../src/domain/product_media.js";
import { MediaKind } from "../../src/domain/media_attachment.js";
import { PhoneNumber } from "../../src/domain/phone_number.js";
import { PinnedDebt } from "../../src/domain/pinned_debt.js";
import { MigrationRunner } from "../../src/infrastructure/postgres/migration_runner.js";
import { PostgresCustomerRepository } from "../../src/infrastructure/postgres/postgres_customer_repository.js";
import { PostgresLedgerRepository } from "../../src/infrastructure/postgres/postgres_ledger_repository.js";
import { PostgresPinnedDebtRepository } from "../../src/infrastructure/postgres/postgres_pinned_debt_repository.js";
import { PostgresMessageLog } from "../../src/infrastructure/postgres/postgres_message_log.js";
import { PostgresProductRepository } from "../../src/infrastructure/postgres/postgres_product_repository.js";
import { PostgresItemizedSaleStore } from "../../src/infrastructure/postgres/postgres_itemized_sale_store.js";
import { Product } from "../../src/domain/product.js";
import { ProductName } from "../../src/domain/product_name.js";
import { InsufficientStock } from "../../src/domain/insufficient_stock.js";
import { ChatId } from "../../src/domain/chat_id.js";
import { IncomingMessage } from "../../src/domain/incoming_message.js";
import { MessageText } from "../../src/domain/message_text.js";
import { OutgoingMessage } from "../../src/domain/outgoing_message.js";
import { FakeLineIdentity } from "../fakes/fake_line_identity.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";
import { makeCustomer } from "../support/debt_fixtures.js";
import { BankDirectory } from "../../src/application/payment_methods/bank_directory.js";
import { PAYMENT_METHOD_KIND_NAMES } from "../../src/config/messages.js";
import { MediaFileStore } from "../../src/infrastructure/files/media_file_store.js";
import { PostgresBankCatalog } from "../../src/infrastructure/postgres/postgres_bank_catalog.js";
import { ensureBusiness } from "../../src/infrastructure/postgres/reference_sql.js";

const DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is required: run scripts/test-integration.sh");
}
const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 2 });
const ANA = "ana";
const OTHER_SHOP = "otra-tienda";
const CUSTOMER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";
const BOT_LINE = PhoneNumber.fromInternational("584120000000");

let sequence = 0;
function entry(kind: LedgerEntryKind, amount: string, currency = Currency.USD, sourceMessageId?: string): LedgerEntry {
  sequence += 1;
  return new LedgerEntry({
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    customerId: CUSTOMER_ID,
    kind,
    amount: Money.parsePositive(amount, currency),
    note: kind === LedgerEntryKind.SALE ? "productos" : null,
    createdAt: new Date(Date.UTC(2026, 10, 21, 12, 0, sequence)),
    sourceMessageId: sourceMessageId ?? `MSG-${sequence}`,
  });
}

beforeAll(async () => {
  await new MigrationRunner(pool, "migrations", new SilentLogger()).run();
});

beforeEach(async () => {
  // Los catálogos (monedas, bancos, tipos) los siembra la migración y no se tocan.
  await pool.query(`TRUNCATE business, bot_line, person, customer, ledger_entry, sale_item, pinned_debt, product,
    stock_movement, product_media, payment_method, reminder, message RESTART IDENTITY CASCADE`);
  await ensureBusiness(pool, ANA);
  await ensureBusiness(pool, OTHER_SHOP);
});

afterAll(async () => {
  await pool.end();
});

describe("MigrationRunner", () => {
  it("can run again without reapplying migrations", async () => {
    await new MigrationRunner(pool, "migrations", new SilentLogger()).run();
    const result = await pool.query("SELECT count(*)::int AS total FROM schema_migrations");
    expect(result.rows[0].total).toBe(13);
  });
});

describe("PostgresCustomerRepository", () => {
  it("stores and finds customers by id, nickname (any accent/case) and phone", async () => {
    const customers = new PostgresCustomerRepository(pool, ANA);
    await customers.add(makeCustomer("María", "584241112233", CUSTOMER_ID));

    expect((await customers.findById(CUSTOMER_ID))?.nickname.value).toBe("María");
    expect((await customers.findByNickname(Nickname.from("MARIA")))?.id).toBe(CUSTOMER_ID);
    expect((await customers.findByPhone(PhoneNumber.fromInternational("584241112233")))?.id).toBe(CUSTOMER_ID);
  });

  it("rejects duplicated nicknames and phones within the same business", async () => {
    const customers = new PostgresCustomerRepository(pool, ANA);
    await customers.add(makeCustomer("Maria", "584241112233", CUSTOMER_ID));

    await expect(customers.add(makeCustomer("maría", "584245556677", OTHER_ID)))
      .rejects.toEqual(new DuplicateCustomer("nickname"));
    await expect(customers.add(makeCustomer("Ana", "584241112233", OTHER_ID)))
      .rejects.toEqual(new DuplicateCustomer("phone"));
  });

  it("keeps each business isolated: same nickname and phone in another shop is fine and invisible", async () => {
    await new PostgresCustomerRepository(pool, ANA).add(makeCustomer("Maria", "584241112233", CUSTOMER_ID));
    const otherShop = new PostgresCustomerRepository(pool, OTHER_SHOP);

    expect(await otherShop.findByNickname(Nickname.from("Maria"))).toBeNull();
    await otherShop.add(makeCustomer("Maria", "584241112233", OTHER_ID));
    expect(await otherShop.listAll()).toHaveLength(1);
  });

  it("persists the line the assistant introduced herself from", async () => {
    const customers = new PostgresCustomerRepository(pool, ANA);
    const customer = makeCustomer("Maria", "584241112233", CUSTOMER_ID);
    await customers.add(customer);

    customer.markIntroducedOn(BOT_LINE);
    await customers.update(customer);

    expect((await customers.findById(CUSTOMER_ID))?.wasIntroducedOn(BOT_LINE)).toBe(true);
  });
});

describe("PostgresLedgerRepository", () => {
  beforeEach(async () => {
    await new PostgresCustomerRepository(pool, ANA).add(makeCustomer("Maria", "584241112233", CUSTOMER_ID));
  });

  it("stores entries exactly (cents) and returns them in order", async () => {
    const ledger = new PostgresLedgerRepository(pool, ANA);
    await ledger.record(entry(LedgerEntryKind.SALE, "15,50"));
    await ledger.record(entry(LedgerEntryKind.SALE, "1.500,75", Currency.VES));
    await ledger.record(entry(LedgerEntryKind.PAYMENT, "0,10"));

    const statement = DebtStatement.fromEntries(await ledger.entriesFor(CUSTOMER_ID));

    expect(statement.fingerprint).toBe("USD:1540|VES:150075");
    expect((await ledger.allEntries())[0].description).toBe("productos");
  });

  it("ignores a second entry from the same owner message", async () => {
    const ledger = new PostgresLedgerRepository(pool, ANA);

    expect(await ledger.record(entry(LedgerEntryKind.SALE, "10", Currency.USD, "SAME"))).toBe(true);
    expect(await ledger.record(entry(LedgerEntryKind.SALE, "10", Currency.USD, "SAME"))).toBe(false);
    expect(await ledger.entriesFor(CUSTOMER_ID)).toHaveLength(1);
  });

  it("rejects amounts that are not positive at the database level", async () => {
    await expect(pool.query(
      `INSERT INTO ledger_entry (business_id, customer_id, kind_id, amount_minor, currency_id, created_at, source_operation_id)
       SELECT c.business_id, c.id, (SELECT id FROM ledger_entry_kind WHERE code = 'sale'), 0,
              (SELECT id FROM currency WHERE code = 'USD'), now(), 'X'
       FROM customer c WHERE c.uuid = $1`,
      [CUSTOMER_ID],
    )).rejects.toThrow(/check constraint/);
  });

  it("does not show entries from other businesses", async () => {
    await new PostgresLedgerRepository(pool, ANA).record(entry(LedgerEntryKind.SALE, "10"));
    expect(await new PostgresLedgerRepository(pool, OTHER_SHOP).allEntries()).toEqual([]);
  });
});

describe("PostgresPinnedDebtRepository", () => {
  beforeEach(async () => {
    await new PostgresCustomerRepository(pool, ANA).add(makeCustomer("Maria", "584241112233", CUSTOMER_ID));
  });

  it("saves, replaces and removes the pinned message of a customer", async () => {
    const pins = new PostgresPinnedDebtRepository(pool, ANA);
    const first = new PinnedDebt({
      customerId: CUSTOMER_ID,
      line: BOT_LINE,
      messageRef: new MessageRef('{"remoteJid":"584241112233@s.whatsapp.net","id":"A","fromMe":true}'),
      statementFingerprint: "USD:1500",
      pinnedAt: new Date("2026-11-21T12:00:00Z"),
    });
    await pins.save(first);
    await pins.save(new PinnedDebt({ ...first, messageRef: new MessageRef("B"), statementFingerprint: "USD:1000" }));

    const stored = await pins.find(CUSTOMER_ID);
    expect(stored?.messageRef.value).toBe("B");
    expect(stored?.isOnLine(BOT_LINE)).toBe(true);
    expect(stored?.statementFingerprint).toBe("USD:1000");
    expect(await pins.listAll()).toHaveLength(1);

    await pins.remove(CUSTOMER_ID);
    expect(await pins.find(CUSTOMER_ID)).toBeNull();
  });
});

describe("PostgresMessageLog", () => {
  const sentAt = new Date("2026-11-21T16:00:00Z");

  it("claims an inbound message only once", async () => {
    const log = new PostgresMessageLog(pool, ANA, new FakeLineIdentity(), () => sentAt);
    const message = makeIncomingMessage("hola", "WA-1", "584241112233");

    expect(await log.claimInbound(message)).toBe(true);
    expect(await log.claimInbound(message)).toBe(false);
  });

  it("stores both directions with the bot line and the other person's phone", async () => {
    const line = new FakeLineIdentity("584120000000");
    const log = new PostgresMessageLog(pool, ANA, line, () => sentAt);
    await log.claimInbound(makeIncomingMessage("hola", "WA-1", "584241112233"));
    await log.recordOutbound(
      new OutgoingMessage(ChatId.from("584241112233@s.whatsapp.net"), MessageText.from("¡Hola! Soy Asistente")),
      { ref: new MessageRef("REF-1") },
    );

    const rows = await pool.query(
      `SELECT d.code AS direction, l.phone AS line_phone, p.phone AS counterpart_phone, m.body
       FROM message m JOIN message_direction d ON d.id = m.direction_id JOIN bot_line l ON l.id = m.line_id
       LEFT JOIN person p ON p.id = m.person_id
       WHERE l.business_id = (SELECT id FROM business WHERE code = $1) ORDER BY m.id`,
      [ANA],
    );
    expect(rows.rows).toEqual([
      { direction: "inbound", line_phone: "584120000000", counterpart_phone: "584241112233", body: "hola" },
      { direction: "outbound", line_phone: "584120000000", counterpart_phone: "584241112233", body: "¡Hola! Soy Asistente" },
    ]);
  });

  it("treats the same WhatsApp id on a new line as a different message", async () => {
    const line = new FakeLineIdentity("584120000000");
    const log = new PostgresMessageLog(pool, ANA, line, () => sentAt);
    const message = makeIncomingMessage("hola", "WA-1", "584241112233");
    await log.claimInbound(message);

    line.switchTo("584129999999");

    expect(await log.claimInbound(message)).toBe(true);
  });
});

describe("PostgresMessageLog.recentTurns", () => {
  it("joins what the customer wrote from a lid with what was sent to their phone number", async () => {
    const log = new PostgresMessageLog(pool, ANA, new FakeLineIdentity(), () => new Date("2026-11-21T16:00:01Z"));
    await log.recordOutbound(
      new OutgoingMessage(ChatId.from("584241112233@s.whatsapp.net"), MessageText.from("🧾 Tu saldo: 8,00 dólares")),
      { ref: new MessageRef("PIN-1") },
    );
    const fromLid = new IncomingMessage({
      id: "L1",
      chatId: ChatId.from("182523946602728@lid"),
      text: MessageText.from("¿cuánto debo?"),
      receivedAt: new Date("2026-11-21T16:00:10Z"),
      senderPhone: PhoneNumber.fromInternational("584241112233"),
    });
    await log.claimInbound(fromLid);

    const turns = await log.recentTurns(fromLid, 20, new Date("2026-11-21T15:00:00Z"));

    expect(turns).toEqual([{ role: "assistant", text: "🧾 Tu saldo: 8,00 dólares" }]);
  });

  it("leaves out every message merged into the one being answered (they go as the current message)", async () => {
    const log = new PostgresMessageLog(pool, ANA, new FakeLineIdentity(), () => new Date("2026-11-21T16:00:05Z"));
    const at = (seconds: number) => new Date(Date.UTC(2026, 10, 21, 16, 0, seconds));
    const message = (text: string, id: string, seconds: number) => new IncomingMessage({
      id, chatId: ChatId.from("584241112233@s.whatsapp.net"), text: MessageText.from(text), receivedAt: at(seconds),
      senderPhone: PhoneNumber.fromInternational("584241112233"),
    });
    await log.claimInbound(message("hola de antes", "OLD", 1));
    await log.claimInbound(message("Agrega ésta foto", "T1", 2));
    await log.claimInbound(message("[imagen sin texto]", "P1", 3));
    const merged = new IncomingMessage({ ...message("Agrega ésta foto\n[imagen sin texto]", "P1", 3), mergedIds: ["T1"] });

    const turns = await log.recentTurns(merged, 20, new Date("2026-11-21T15:00:00Z"));

    expect(turns).toEqual([{ role: "user", text: "hola de antes" }]);
  });

  it("returns the chat's recent turns in order, without the message being answered or other chats", async () => {
    const log = new PostgresMessageLog(pool, ANA, new FakeLineIdentity(), () => new Date("2026-11-21T16:00:05Z"));
    const chat = ChatId.from("584241112233@s.whatsapp.net");
    const at = (seconds: number) => new Date(Date.UTC(2026, 10, 21, 16, 0, seconds));
    const incoming = (text: string, id: string, seconds: number, phone = "584241112233") => {
      const base = makeIncomingMessage(text, id, phone);
      return Object.assign(Object.create(Object.getPrototypeOf(base)), base, { receivedAt: at(seconds) });
    };
    await log.claimInbound(incoming("hola", "A", 1));
    await log.recordOutbound(new OutgoingMessage(chat, MessageText.from("¡Hola! Soy Asistente")), { ref: new MessageRef("R1") });
    await log.claimInbound(incoming("otro chat", "B", 2, "584245556677"));
    const current = incoming("¿cuánto debo?", "C", 10);
    await log.claimInbound(current);

    const turns = await log.recentTurns(current, 20, at(0));

    expect(turns).toEqual([
      { role: "user", text: "hola" },
      { role: "assistant", text: "¡Hola! Soy Asistente" },
    ]);
  });
});

describe("PostgresMessageLog and photos", () => {
  it("keeps photo/video sends in the log but leaves them out of the turns the model sees", async () => {
    const log = new PostgresMessageLog(pool, ANA, new FakeLineIdentity(), () => new Date("2026-11-23T10:00:00Z"));
    const chat = ChatId.from("584241112233@s.whatsapp.net");
    await log.recordOutbound(new OutgoingMessage(chat, MessageText.from("📸 Cuaderno · 1,50 euros"), null,
      [{ kind: MediaKind.IMAGE, data: new Uint8Array([1]), mimeType: "image/jpeg" }]), { ref: new MessageRef("S-1") });
    await log.recordOutbound(new OutgoingMessage(chat, MessageText.from("¡Ahí te pasé las fotos!")), { ref: new MessageRef("S-2") });

    const turns = await log.recentTurns(makeIncomingMessage("otra vez", "IN-9", "584241112233"), 10, new Date("2026-11-01"));
    expect(turns.map((turn) => turn.text)).toEqual(["¡Ahí te pasé las fotos!"]);
    const stored = await pool.query("SELECT media_count FROM message WHERE external_id = 'S-1'");
    expect(stored.rows[0].media_count).toBe(1);
  });
});

describe("PostgresMessageLog.hasNewerInbound", () => {
  const at = (seconds: number) => new Date(Date.UTC(2026, 10, 21, 17, 0, seconds));
  const inbound = (id: string, seconds: number, phone = "584241112233") =>
    new IncomingMessage({ ...makeIncomingMessage("x", id, phone), receivedAt: at(seconds) });

  it("is true only when the same person wrote again after the message", async () => {
    const log = new PostgresMessageLog(pool, ANA, new FakeLineIdentity(), () => at(0));
    const first = inbound("N1", 1);
    await log.claimInbound(first);
    expect(await log.hasNewerInbound(first)).toBe(false);

    await log.claimInbound(inbound("OTHER-PERSON", 5, "584245556677"));
    expect(await log.hasNewerInbound(first)).toBe(false);

    await log.claimInbound(inbound("N2", 3));
    expect(await log.hasNewerInbound(first)).toBe(true);
  });
});

describe("Payment references (migration 003)", () => {
  beforeEach(async () => {
    await new PostgresCustomerRepository(pool, ANA).add(makeCustomer("Maria", "584241112233", CUSTOMER_ID));
  });

  const payment = (reference: string, kind = LedgerEntryKind.PAYMENT, source = `SRC-${reference}-${kind}`) =>
    new LedgerEntry({ ...entry(kind, "5"), paymentReference: reference, sourceMessageId: source });

  it("stores and finds a payment by reference, and refuses the same reference twice", async () => {
    const ledger = new PostgresLedgerRepository(pool, ANA);

    expect(await ledger.record(payment("000444555666"))).toBe(true);
    expect(await ledger.record(payment("000444555666", LedgerEntryKind.PAYMENT, "OTHER-MESSAGE"))).toBe(false);
    expect((await ledger.findPaymentByReference("000444555666"))?.paymentReference).toBe("000444555666");
  });

  it("records a reversal once and reports it", async () => {
    const ledger = new PostgresLedgerRepository(pool, ANA);
    await ledger.record(payment("000444555666"));

    expect(await ledger.isReversed("000444555666")).toBe(false);
    expect(await ledger.record(payment("000444555666", LedgerEntryKind.PAYMENT_REVERSAL))).toBe(true);
    expect(await ledger.record(payment("000444555666", LedgerEntryKind.PAYMENT_REVERSAL, "AGAIN"))).toBe(false);
    expect(await ledger.isReversed("000444555666")).toBe(true);
  });

  it("records a restoration once and reports it", async () => {
    const ledger = new PostgresLedgerRepository(pool, ANA);
    await ledger.record(payment("000444555666"));
    await ledger.record(payment("000444555666", LedgerEntryKind.PAYMENT_REVERSAL));

    expect(await ledger.isRestored("000444555666")).toBe(false);
    expect(await ledger.record(payment("000444555666", LedgerEntryKind.PAYMENT_RESTORATION))).toBe(true);
    expect(await ledger.record(payment("000444555666", LedgerEntryKind.PAYMENT_RESTORATION, "AGAIN"))).toBe(false);
    expect(await ledger.isRestored("000444555666")).toBe(true);
  });
});

describe("Payments to confirm (migration 006)", () => {
  beforeEach(async () => {
    await new PostgresCustomerRepository(pool, ANA).add(makeCustomer("Maria", "584241112233", CUSTOMER_ID));
  });

  const customerPayment = (reference: string, evidence: PaymentEvidence | null = PaymentEvidence.CUSTOMER_WORD) =>
    new LedgerEntry({ ...entry(LedgerEntryKind.PAYMENT, "5"), paymentReference: reference, paymentEvidence: evidence });

  it("lists customer payments until the owner confirms or cancels them; hers never need it", async () => {
    const ledger = new PostgresLedgerRepository(pool, ANA);
    await ledger.record(customerPayment("3816"));
    await ledger.record(customerPayment("000444555666", PaymentEvidence.RECEIPT));
    await ledger.record(customerPayment("777777", null));
    await ledger.record(customerPayment("555555"));
    await ledger.record(new LedgerEntry({ ...entry(LedgerEntryKind.PAYMENT_REVERSAL, "5"), paymentReference: "555555" }));

    expect((await ledger.unconfirmedPayments()).map((p) => [p.paymentReference, p.paymentEvidence]))
      .toEqual([["3816", "customer_word"], ["000444555666", "receipt"]]);
    expect(await ledger.confirmPayment("3816", new Date())).toBe(true);
    expect(await ledger.confirmPayment("3816", new Date())).toBe(false);
    expect(await ledger.confirmPayment("555555", new Date())).toBe(false);
    expect((await ledger.unconfirmedPayments()).map((p) => p.paymentReference)).toEqual(["000444555666"]);
    expect((await ledger.findPaymentByReference("3816"))?.confirmedAt).toBeInstanceOf(Date);
    expect(await new PostgresLedgerRepository(pool, OTHER_SHOP).unconfirmedPayments()).toEqual([]);
  });
});

describe("Catalog and stock (migration 005)", () => {
  const AVENA_ID = "33333333-3333-4333-8333-333333333333";
  const TORTA_ID = "44444444-4444-4444-8444-444444444444";
  const product = (id: string, name: string, price: string, stock: number | null) =>
    new Product({ id, name: ProductName.from(name), price: Money.parsePositive(price, Currency.USD), stock, active: true });

  beforeEach(async () => {
    await new PostgresCustomerRepository(pool, ANA).add(makeCustomer("Maria", "584241112233", CUSTOMER_ID));
    const products = new PostgresProductRepository(pool, ANA);
    await products.save(product(AVENA_ID, "Cuadernos", "1,50", null));
    await products.save(product(TORTA_ID, "Torta", "12", null));
    await products.count(AVENA_ID, 5, "COUNT-1");
  });

  it("finds products by name without case or accents, per business", async () => {
    const products = new PostgresProductRepository(pool, ANA);
    expect((await products.findByName(ProductName.from("CUADERNOS")))?.stock).toBe(5);
    expect(await new PostgresProductRepository(pool, OTHER_SHOP).findByName(ProductName.from("Torta"))).toBeNull();
  });

  it("finds a product by its singular or plural", async () => {
    const products = new PostgresProductRepository(pool, ANA);
    await products.save(new Product({ id: "70000000-0000-4000-8000-000000000001", name: ProductName.from("Cuaderno"),
      price: Money.parsePositive("1,50", Currency.EUR), stock: 40, active: true }));

    expect((await products.findByName(ProductName.from("cuadernos")))?.name.value).toBe("Cuaderno");
    const found = (await products.findByName(ProductName.from("Cuaderno")))!;
    await products.save(found.with({ description: "Producto de granola con frutos secos" }));
    expect((await products.findByName(ProductName.from("Cuaderno")))?.description).toBe("Producto de granola con frutos secos");
    expect(await products.findByName(ProductName.from("granola"))).toBeNull();
  });

  it("restocks once per operation and leaves movements", async () => {
    const products = new PostgresProductRepository(pool, ANA);
    expect(await products.restock(AVENA_ID, 10, "R-1")).toBe(15);
    expect(await products.restock(AVENA_ID, 10, "R-1")).toBe(15);
    const moves = await pool.query(
      `SELECT r.code AS reason, m.change FROM stock_movement m JOIN stock_movement_reason r ON r.id = m.reason_id
       JOIN product p ON p.id = m.product_id WHERE p.uuid = $1 ORDER BY m.id`, [AVENA_ID]);
    expect(moves.rows).toEqual([{ reason: "count", change: 5 }, { reason: "restock", change: 10 }]);
  });

  it("stores the wholesale price and cancels a sale once, returning its stock (migration 012)", async () => {
    const products = new PostgresProductRepository(pool, ANA);
    const avena = (await products.findByName(ProductName.from("Cuadernos")))!;
    await products.save(avena.with({ wholesale: { price: Money.parsePositive("1,25", avena.price.currency), minQuantity: 3 } }));
    const withWholesale = (await products.findByName(ProductName.from("Cuadernos")))!;
    expect(withWholesale.wholesale).toMatchObject({ minQuantity: 3 });
    expect(withWholesale.unitPriceFor(4).toDecimalText()).toBe("1.25");

    const store = new PostgresItemizedSaleStore(pool, ANA);
    const sale = new LedgerEntry({ ...entry(LedgerEntryKind.SALE, "5"), sourceMessageId: "SALE-W/USD" });
    await store.record({ entries: [{ entry: sale, lines: [
      { product: withWholesale, quantity: 4, unitPrice: withWholesale.unitPriceFor(4), total: withWholesale.unitPriceFor(4).times(4) },
    ] }] });
    expect((await products.findByName(ProductName.from("Cuadernos")))?.stock).toBe(1);

    const cancellation = (id: string, source: string) => new LedgerEntry({ ...entry(LedgerEntryKind.SALE_CANCELLATION, "5"),
      id, sourceMessageId: source, cancelsEntryId: sale.id });
    expect(await store.cancel(sale, cancellation("00000000-0000-4000-8000-00000000c001", "CANCEL-1")))
      .toEqual({ cancelled: true, restocked: [{ productName: "Cuadernos", quantity: 4 }] });
    expect(await store.cancel(sale, cancellation("00000000-0000-4000-8000-00000000c002", "CANCEL-2")))
      .toEqual({ cancelled: false, restocked: [] });
    expect((await products.findByName(ProductName.from("Cuadernos")))?.stock).toBe(5);
    const statement = DebtStatement.fromEntries(await new PostgresLedgerRepository(pool, ANA).entriesFor(CUSTOMER_ID));
    expect(statement.isSettled).toBe(true);
  });

  it("records an itemized sale atomically: entry, items and stock", async () => {
    const products = new PostgresProductRepository(pool, ANA);
    const avena = await products.findByName(ProductName.from("Cuadernos"));
    const torta = await products.findByName(ProductName.from("Torta"));
    const sale = new LedgerEntry({ ...entry(LedgerEntryKind.SALE, "15"), sourceMessageId: "SALE-1/USD" });
    const store = new PostgresItemizedSaleStore(pool, ANA);

    expect(await store.record({ entries: [{ entry: sale, lines: [
      { product: avena!, quantity: 2, unitPrice: avena!.price, total: avena!.price.times(2) },
      { product: torta!, quantity: 1, unitPrice: torta!.price, total: torta!.price },
    ] }] })).toBe(true);

    expect((await products.findByName(ProductName.from("Cuadernos")))?.stock).toBe(3);
    expect((await products.findByName(ProductName.from("Torta")))?.stock).toBeNull();
    const items = await pool.query("SELECT quantity, unit_price_minor FROM sale_item ORDER BY quantity");
    expect(items.rows).toEqual([{ quantity: 1, unit_price_minor: "1200" }, { quantity: 2, unit_price_minor: "150" }]);
  });

  it("rolls everything back when stock is not enough", async () => {
    const products = new PostgresProductRepository(pool, ANA);
    const avena = await products.findByName(ProductName.from("Cuadernos"));
    const torta = await products.findByName(ProductName.from("Torta"));
    const sale = new LedgerEntry({ ...entry(LedgerEntryKind.SALE, "21"), sourceMessageId: "SALE-2/USD" });

    await expect(new PostgresItemizedSaleStore(pool, ANA).record({ entries: [{ entry: sale, lines: [
      { product: torta!, quantity: 1, unitPrice: torta!.price, total: torta!.price },
      { product: avena!, quantity: 6, unitPrice: avena!.price, total: avena!.price.times(6) },
    ] }] })).rejects.toBeInstanceOf(InsufficientStock);

    expect((await products.findByName(ProductName.from("Cuadernos")))?.stock).toBe(5);
    expect(await new PostgresLedgerRepository(pool, ANA).allEntries()).toEqual([]);
    expect((await pool.query("SELECT count(*)::int AS n FROM sale_item")).rows[0].n).toBe(0);
  });
});

describe("Reminders (migration 007)", () => {
  beforeEach(async () => {
    await new PostgresCustomerRepository(pool, ANA).add(makeCustomer("Maria", "584241112233", CUSTOMER_ID));
  });

  let ids = 0;
  const reminder = (dueAt: string, operation: string, chat = "584241112233@s.whatsapp.net") => new Reminder({
    id: `30000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`,
    chatId: ChatId.from(chat), customerId: CUSTOMER_ID, dueAt: new Date(dueAt), topic: "pagar los productos",
    aboutDebt: true, requestedBy: ReminderRequester.CUSTOMER, createdAt: new Date("2026-11-21T16:00:00Z"),
    sourceOperationId: operation,
  });

  it("stores reminders once, lists the due ones in order and forgets sent or cancelled ones", async () => {
    const reminders = new PostgresReminderRepository(pool, ANA);
    expect(await reminders.add(reminder("2026-11-21T16:10:00Z", "op-2"))).toBe(true);
    expect(await reminders.add(reminder("2026-11-21T16:05:00Z", "op-1"))).toBe(true);
    expect(await reminders.add(reminder("2026-11-21T16:05:00Z", "op-1"))).toBe(false);
    await reminders.add(reminder("2026-11-22T11:30:00Z", "op-3"));

    const due = await reminders.due(new Date("2026-11-21T16:30:00Z"), 10);
    expect(due.map((r) => r.dueAt.toISOString())).toEqual(["2026-11-21T16:05:00.000Z", "2026-11-21T16:10:00.000Z"]);
    expect(due[0]).toMatchObject({ topic: "pagar los productos", aboutDebt: true, requestedBy: "customer", customerId: CUSTOMER_ID });

    await reminders.markSent(due[0].id, new Date());
    await reminders.cancel(due[1].id, new Date());
    expect(await reminders.due(new Date("2026-11-21T16:30:00Z"), 10)).toEqual([]);
    expect(await reminders.cancelPendingFor("584241112233@s.whatsapp.net", new Date())).toBe(1);
    expect(await reminders.pendingFor("584241112233@s.whatsapp.net")).toEqual([]);
    expect(await new PostgresReminderRepository(pool, OTHER_SHOP).due(new Date("2030-01-01"), 10)).toEqual([]);
  });
});

describe("Payment methods and product media (migration 008)", () => {
  it("stores payment methods by fields, one per kind and bank, per business", async () => {
    const methods = new PostgresPaymentMethodRepository(pool, ANA, PAYMENT_METHOD_KIND_NAMES);
    await methods.save(new PaymentMethod({ id: "40000000-0000-4000-8000-000000000001", kind: PaymentMethodKind.PAGO_MOVIL,
      name: "Pago Móvil Banesco", currency: Currency.VES, active: true, bank: "Banesco", bankCode: "0134",
      phone: "04145550101", idDocument: "11222333" }));

    const found = await methods.findByKey(keyOf(PaymentMethodKind.PAGO_MOVIL, "banesco"));
    expect(found).toMatchObject({ name: "Pago Móvil Banesco", bank: "Banesco", bankCode: "0134", phone: "04145550101", idDocument: "11222333", email: null });
    await methods.save(found!.with({ active: false }));
    expect(await methods.listActive()).toEqual([]);
    expect(await new PostgresPaymentMethodRepository(pool, OTHER_SHOP, PAYMENT_METHOD_KIND_NAMES).findByKey(found!.key)).toBeNull();
  });

  it("two free-text («other») methods do not clash when both are deactivated", async () => {
    const methods = new PostgresPaymentMethodRepository(pool, ANA, PAYMENT_METHOD_KIND_NAMES);
    const other = (id: string, name: string) => new PaymentMethod({ id, kind: PaymentMethodKind.OTHER, name,
      currency: Currency.VES, active: true, notes: "texto libre" });
    await methods.save(other("40000000-0000-4000-8000-000000000011", "Pago Móvil Venezuela"));
    await methods.save(other("40000000-0000-4000-8000-000000000012", "Pago Móvil Banesco"));

    for (const method of await methods.listActive()) {
      await methods.save(method.with({ active: false }));
    }

    expect(await methods.listActive()).toEqual([]);
  });

  it("keeps photos and videos in the media folder, once per message; the kind comes from the MIME type", async () => {
    const products = new PostgresProductRepository(pool, ANA);
    const productId = "50000000-0000-4000-8000-000000000001";
    await products.save(new Product({ id: productId, name: ProductName.from("Torta"), price: Money.parsePositive("12", Currency.USD), stock: null, active: true }));
    const folder = await mkdtemp(path.join(tmpdir(), "media-"));
    const media = new PostgresProductMediaRepository(pool, ANA, new MediaFileStore(folder), new SilentLogger());
    const file = (id: string, mimeType: string, source: string) => new ProductMedia({ id, productId,
      data: new Uint8Array([0, 255, 7]), mimeType, createdAt: new Date(`2026-11-22T12:00:0${id.slice(-1)}Z`),
      sourceMessageId: source });

    expect(await media.add(file("60000000-0000-4000-8000-000000000001", "image/jpeg", "M1"))).toBe(true);
    expect(await media.add(file("60000000-0000-4000-8000-000000000002", "image/jpeg", "M1"))).toBe(false);
    await media.add(file("60000000-0000-4000-8000-000000000003", "video/mp4", "M2"));

    expect((await readdir(folder)).sort()).toEqual(["60000000-0000-4000-8000-000000000001", "60000000-0000-4000-8000-000000000003"]);
    const listed = await media.listFor(productId);
    expect(listed.map((m) => [m.kind, Array.from(m.data)])).toEqual([[MediaKind.IMAGE, [0, 255, 7]], [MediaKind.VIDEO, [0, 255, 7]]]);
    expect(await media.countByProduct()).toEqual(new Map([[productId, 2]]));
    expect(await media.removeAllFor(productId)).toBe(2);
    expect(await media.listFor(productId)).toEqual([]);
  });
});

describe("Schema v2 (migration 012)", () => {
  it("loads the Venezuelan banks and their aliases from the database", async () => {
    const banks = new BankDirectory(await new PostgresBankCatalog(pool).load());
    expect(banks.resolve("bdv", null)).toEqual({ kind: "found", name: "Venezuela", code: "0102" });
    expect(banks.resolve(null, "0134")).toEqual({ kind: "found", name: "Banesco", code: "0134" });
  });

  it("one person can be a customer of several businesses, with a different nickname in each", async () => {
    await new PostgresCustomerRepository(pool, ANA).add(makeCustomer("Marta", "584241112233", CUSTOMER_ID));
    await new PostgresCustomerRepository(pool, OTHER_SHOP).add(makeCustomer("Señora", "584241112233", OTHER_ID));

    expect((await pool.query("SELECT count(*)::int AS n FROM person")).rows[0].n).toBe(1);
    expect((await new PostgresCustomerRepository(pool, OTHER_SHOP).findByPhone(PhoneNumber.fromInternational("584241112233")))
      ?.nickname.value).toBe("Señora");
  });

  it("rebuilds the description of an itemized sale from its items, without storing it", async () => {
    await new PostgresCustomerRepository(pool, ANA).add(makeCustomer("Maria", "584241112233", CUSTOMER_ID));
    const products = new PostgresProductRepository(pool, ANA);
    const granola = new Product({ id: "70000000-0000-4000-8000-000000000009", name: ProductName.from("Cuadernos"),
      price: Money.parsePositive("1,50", Currency.EUR), stock: 60, active: true,
      wholesale: { price: Money.parsePositive("1,25", Currency.EUR), minQuantity: 10 } });
    await products.save(granola);
    const sale = new LedgerEntry({ ...entry(LedgerEntryKind.SALE, "62,50", Currency.EUR), note: "entrega el sábado",
      items: [{ productName: "Cuadernos", quantity: 50, wholesale: true }], sourceMessageId: "SALE-50/EUR" });

    await new PostgresItemizedSaleStore(pool, ANA).record({ entries: [{ entry: sale, lines: [
      { product: granola, quantity: 50, unitPrice: granola.unitPriceFor(50), total: granola.unitPriceFor(50).times(50), wholesale: true },
    ] }] });

    const [stored] = await new PostgresLedgerRepository(pool, ANA).entriesFor(CUSTOMER_ID);
    expect(stored.description).toBe("50 × Cuadernos (al mayor) · entrega el sábado");
    expect((await pool.query("SELECT note FROM ledger_entry")).rows[0].note).toBe("entrega el sábado");
    expect((await products.findByName(ProductName.from("Cuadernos")))?.stock).toBe(10);
  });
});
