import { describe, expect, it } from "vitest";
import { DebtPinService } from "../../src/application/debt/debt_pin_service.js";
import { LineHandoffSender } from "../../src/application/debt/line_handoff_sender.js";
import { ChatId } from "../../src/domain/chat_id.js";
import { MessageText } from "../../src/domain/message_text.js";
import { OutgoingMessage } from "../../src/domain/outgoing_message.js";
import { Currency } from "../../src/domain/currency.js";
import { LedgerEntry } from "../../src/domain/ledger_entry.js";
import { LedgerEntryKind } from "../../src/domain/ledger_entry_kind.js";
import { Money } from "../../src/domain/money.js";
import { FakeLineIdentity } from "../fakes/fake_line_identity.js";
import { ImmediatePacer } from "../fakes/immediate_pacer.js";
import { InMemoryCustomerRepository } from "../fakes/in_memory_customer_repository.js";
import { InMemoryLedgerRepository } from "../fakes/in_memory_ledger_repository.js";
import { InMemoryPinnedDebtRepository } from "../fakes/in_memory_pinned_debt_repository.js";
import { RecordingChatPinner } from "../fakes/recording_chat_pinner.js";
import { RecordingMessageSender } from "../fakes/recording_message_sender.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { makeCustomer, makeDebtTexts, TEST_NOW } from "../support/debt_fixtures_clock.js";

const CUSTOMER_JID = "584241112233@s.whatsapp.net";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

async function setUp() {
  const customers = new InMemoryCustomerRepository();
  const ledger = new InMemoryLedgerRepository();
  const pins = new InMemoryPinnedDebtRepository();
  const sender = new RecordingMessageSender();
  const pinner = new RecordingChatPinner();
  const logger = new SilentLogger();
  const line = new FakeLineIdentity();
  let now = TEST_NOW;
  const service = new DebtPinService({
    customers, ledger, pins, sender, pinner, line,
    pacer: new ImmediatePacer(),
    texts: makeDebtTexts(),
    now: () => now,
    logger,
  });
  const customer = makeCustomer();
  await customers.add(customer);
  let messages = 0;
  const record = async (kind: LedgerEntryKind, amount: string, currency = Currency.USD) => {
    messages += 1;
    await ledger.record(new LedgerEntry({
      id: `E${messages}`, customerId: customer.id, kind,
      amount: Money.parsePositive(amount, currency), note: null, createdAt: now,
      sourceMessageId: `M${messages}`,
    }));
    await service.refresh(customer.id);
  };
  const advanceDays = (days: number) => { now = new Date(now.getTime() + days * MS_PER_DAY); };
  return { service, sender, pinner, pins, customers, customer, logger, line, record, advanceDays };
}

describe("DebtPinService", () => {
  it("introduces the assistant on first contact, then sends and pins the debt", async () => {
    const { sender, pinner, record } = await setUp();

    await record(LedgerEntryKind.SALE, "15");

    const texts = sender.textsTo(CUSTOMER_JID);
    expect(texts).toHaveLength(2);
    expect(texts[0]).toContain("Soy Ana, asistente de Tienda Demo");
    expect(texts[1]).toBe("🧾 *Tu saldo con Tienda Demo*\n• $ 15,00\n\n_Actualizado el 21/11/26_");
    expect(pinner.actions).toEqual(["pin:sent-2"]);
  });

  it("introduces the assistant only once", async () => {
    const { sender, record } = await setUp();
    await record(LedgerEntryKind.SALE, "15");
    await record(LedgerEntryKind.SALE, "5");
    expect(sender.textsTo(CUSTOMER_JID).filter((text) => text.includes("Soy Ana"))).toHaveLength(1);
  });

  it("replaces the pinned message when the debt changes: pins the new one, then unpins the old", async () => {
    const { pinner, pins, customer, record } = await setUp();
    await record(LedgerEntryKind.SALE, "15");

    await record(LedgerEntryKind.PAYMENT, "5");

    expect(pinner.actions).toEqual(["pin:sent-2", "pin:sent-3", "unpin:sent-2"]);
    expect((await pins.find(customer.id))?.messageRef.value).toBe("sent-3");
  });

  it("shows every currency and credits in the pinned message", async () => {
    const { sender, record } = await setUp();
    await record(LedgerEntryKind.SALE, "10");
    await record(LedgerEntryKind.PAYMENT, "300", Currency.VES);
    expect(sender.textsTo(CUSTOMER_JID).at(-1)).toContain("• $ 10,00\n• Bs 300,00 a tu favor");
  });

  it("does nothing when the balance did not change", async () => {
    const { service, sender, customer, record } = await setUp();
    await record(LedgerEntryKind.SALE, "15");
    const before = sender.sent.length;

    await service.refresh(customer.id);

    expect(sender.sent).toHaveLength(before);
  });

  it("unpins and thanks the customer when the debt is settled", async () => {
    const { sender, pinner, pins, customer, record } = await setUp();
    await record(LedgerEntryKind.SALE, "15");

    await record(LedgerEntryKind.PAYMENT, "15");

    expect(pinner.actions.at(-1)).toBe("unpin:sent-2");
    expect(await pins.find(customer.id)).toBeNull();
    expect(sender.textsTo(CUSTOMER_JID).at(-1)).toContain("quedó en cero");
  });

  it("keeps the new pin when the old one cannot be unpinned", async () => {
    const { pinner, pins, customer, logger, record } = await setUp();
    await record(LedgerEntryKind.SALE, "15");
    pinner.shouldFailUnpin = true;

    await record(LedgerEntryKind.SALE, "5");

    expect((await pins.find(customer.id))?.messageRef.value).toBe("sent-3");
    expect(logger.entries.some((entry) => entry.message === "Could not unpin previous debt message")).toBe(true);
  });

  it("re-pins messages that are due before WhatsApp unpins them", async () => {
    const { service, pinner, pins, customer, record, advanceDays } = await setUp();
    await record(LedgerEntryKind.SALE, "15");

    advanceDays(24);
    expect(await service.renewDue(25)).toBe(0);
    advanceDays(1);
    expect(await service.renewDue(25)).toBe(1);

    expect(pinner.actions).toEqual(["pin:sent-2", "pin:sent-2"]);
    expect((await pins.find(customer.id))?.pinnedAt).toEqual(new Date(TEST_NOW.getTime() + 25 * MS_PER_DAY));
  });

  describe("after the bot changes number (e.g. the old one was banned)", () => {
    it("introduces the assistant again and pins the debt on the new number, without touching the old pin", async () => {
      const { service, sender, pinner, pins, customer, line, record } = await setUp();
      await record(LedgerEntryKind.SALE, "15");
      line.switchTo("584129999999");

      expect(await service.moveToCurrentLine(10)).toBe(1);

      const texts = sender.textsTo(CUSTOMER_JID);
      expect(texts.filter((text) => text.includes("Soy Ana"))).toHaveLength(2);
      expect(pinner.actions).toEqual(["pin:sent-2", "pin:sent-4"]);
      expect((await pins.find(customer.id))?.line.digits).toBe("584129999999");
    });

    it("moves customers in small batches to avoid flooding a fresh number", async () => {
      const { service, customers, line, record } = await setUp();
      await record(LedgerEntryKind.SALE, "15");
      for (const [index, digits] of ["584241112244", "584241112255"].entries()) {
        const other = makeCustomer(`Cliente${index}`, digits, `customer-${index + 2}`);
        await customers.add(other);
      }
      line.switchTo("584129999999");

      expect(await service.moveToCurrentLine(1)).toBe(1);
      expect(await service.moveToCurrentLine(1)).toBe(0);
    });

    it("does not renew pins that live on the old number", async () => {
      const { service, line, record, advanceDays } = await setUp();
      await record(LedgerEntryKind.SALE, "15");
      line.switchTo("584129999999");
      advanceDays(30);

      expect(await service.renewDue(25)).toBe(0);
    });

    it("forgets the old pin silently when the debt is paid before moving", async () => {
      const { sender, pinner, pins, customer, line, record } = await setUp();
      await record(LedgerEntryKind.SALE, "15");
      line.switchTo("584129999999");
      const sentBefore = sender.sent.length;

      await record(LedgerEntryKind.PAYMENT, "15");

      expect(await pins.find(customer.id)).toBeNull();
      expect(pinner.actions).toEqual(["pin:sent-2"]);
      expect(sender.sent).toHaveLength(sentBefore);
    });
  });
});

describe("LineHandoffSender", () => {
  it("with a new number, introduces and pins the balance right before the first message to that customer", async () => {
    const { service, sender, pins, customers, customer, logger, line, record } = await setUp();
    await record(LedgerEntryKind.SALE, "3");
    line.switchTo("584147885504");
    sender.sent.length = 0;
    const handoff = new LineHandoffSender(sender, customers, pins, line, (id) => service.refresh(id), logger);

    await handoff.send(new OutgoingMessage(ChatId.from(CUSTOMER_JID), MessageText.from("¡Buenas tardes! Te recuerdo: pagar lo que debes.")));
    await handoff.send(new OutgoingMessage(ChatId.from(CUSTOMER_JID), MessageText.from("¿Algo más?")));

    const texts = sender.textsTo(CUSTOMER_JID);
    expect(texts).toHaveLength(4);
    expect(texts[0]).toContain("Soy Ana");
    expect(texts[1]).toContain("Tu saldo");
    expect(texts[2]).toBe("¡Buenas tardes! Te recuerdo: pagar lo que debes.");
    expect(texts[3]).toBe("¿Algo más?");
    expect(await service.moveToCurrentLine(10)).toBe(0);
  });

  it("does nothing extra when the balance is already pinned on this number, or for chats that are not customers", async () => {
    const { service, sender, pins, customers, logger, line, record } = await setUp();
    await record(LedgerEntryKind.SALE, "3");
    sender.sent.length = 0;
    const handoff = new LineHandoffSender(sender, customers, pins, line, (id) => service.refresh(id), logger);

    await handoff.send(new OutgoingMessage(ChatId.from(CUSTOMER_JID), MessageText.from("hola")));
    await handoff.send(new OutgoingMessage(ChatId.from("584140000001@s.whatsapp.net"), MessageText.from("aviso a la dueña")));

    expect(sender.sent.map((m) => m.text.value)).toEqual(["hola", "aviso a la dueña"]);
  });
});

