import { describe, expect, it } from "vitest";
import { CancelRemindersTool } from "../../src/application/agent/tools/cancel_reminders_tool.js";
import { ScheduleReminderTool } from "../../src/application/agent/tools/schedule_reminder_tool.js";
import { CustomerFinder } from "../../src/application/commands/customer_finder.js";
import { CurrencyConverter } from "../../src/application/rates/currency_converter.js";
import { LocalClock } from "../../src/application/reminders/local_clock.js";
import { ReminderDispatcher } from "../../src/application/reminders/reminder_dispatcher.js";
import { ReminderTargetResolver } from "../../src/application/reminders/reminder_target_resolver.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { OWNER_TEXTS } from "../../src/config/owner_texts.js";
import { REMINDER_POLICY, REMINDER_TEXTS } from "../../src/config/reminders.js";
import { ReminderRequester } from "../../src/domain/reminder.js";
import { WhatsAppNotConnected } from "../../src/infrastructure/whatsapp/whatsapp_not_connected.js";
import { FixedExchangeRates } from "../fakes/fixed_exchange_rates.js";
import { InMemoryReminderRepository } from "../fakes/in_memory_reminder_repository.js";
import { RecordingMessageSender } from "../fakes/recording_message_sender.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { ThrowingMessageSender } from "../fakes/throwing_message_sender.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";
import { buildOwnerHarness, OWNER_PHONE } from "../support/owner_harness.js";

const CARACAS = "America/Caracas";
const MARIA_PHONE = "584241112233";
const MARIA_CHAT = `${MARIA_PHONE}@s.whatsapp.net`;
// Sábado 21/11/2026, 12:00 en Caracas.
const NOON = new Date("2026-11-21T16:00:00Z");

async function setUp() {
  const owner = buildOwnerHarness(new FixedExchangeRates());
  await owner.say(`cliente ${MARIA_PHONE} Maria`);
  await owner.say("venta Maria 15 eur productos");
  const reminders = new InMemoryReminderRepository();
  const clock = new LocalClock(CARACAS);
  let now = NOON;
  const targets = new ReminderTargetResolver(owner.customers, new CustomerFinder(owner.customers, OWNER_TEXTS.unknownCustomer));
  let ids = 0;
  const toolDeps = {
    reminders, targets, clock, policy: REMINDER_POLICY, describe: (instant: Date) => instant.toISOString(),
    now: () => now, newId: () => `reminder-${++ids}`,
  };
  const forCustomer = new ScheduleReminderTool(TOOL_DEFINITIONS.customerReminder, ReminderRequester.CUSTOMER, toolDeps);
  const forOwner = new ScheduleReminderTool(TOOL_DEFINITIONS.ownerReminder, ReminderRequester.OWNER, toolDeps);
  const cancel = new CancelRemindersTool(TOOL_DEFINITIONS.cancelCustomerReminders, ReminderRequester.CUSTOMER, reminders, targets, () => now);
  let operations = 0;
  const run = (tool: ScheduleReminderTool | CancelRemindersTool, args: Record<string, unknown>, phone = MARIA_PHONE) =>
    tool.execute(args, { message: makeIncomingMessage("avísame", `M-${++operations}`, phone), nextOperationId: () => `op-${++operations}` });
  const dispatcher = (sender = new RecordingMessageSender()) => ({
    sender,
    dispatcher: new ReminderDispatcher({
      reminders, customers: owner.customers, ledger: owner.ledger, converter: new CurrencyConverter(new FixedExchangeRates()),
      sender, money: owner.money, clock, policy: REMINDER_POLICY, texts: REMINDER_TEXTS, ownerName: "Ana",
      now: () => now, logger: new SilentLogger(),
    }),
  });
  return { owner, reminders, run, forCustomer, forOwner, cancel, dispatcher, at: (instant: string) => { now = new Date(instant); } };
}

describe("LocalClock", () => {
  it("turns a local date and time of the business into an instant, and back", () => {
    const clock = new LocalClock(CARACAS);

    expect(clock.toInstant("2026-11-23", "07:30")?.toISOString()).toBe("2026-11-23T11:30:00.000Z");
    expect(clock.partsOf(new Date("2026-11-23T11:30:00Z"))).toEqual({ date: "2026-11-23", hour: 7, minute: 30 });
    expect(clock.toInstant("2026-11-23", "25:00")).toBeNull();
    expect(clock.toInstant("mañana", "07:30")).toBeNull();
  });
});

describe("Scheduling reminders", () => {
  it("a customer schedules one for themselves, in some minutes or at a local date and time", async () => {
    const { run, forCustomer, reminders } = await setUp();

    expect(await run(forCustomer, { in_minutes: 5, topic: "el monto en bolívares", about_debt: true }))
      .toMatchObject({ scheduled: true, for: "Maria", when: "2026-11-21T16:05:00.000Z" });
    expect(await run(forCustomer, { date: "2026-11-23", time: "07:30", topic: "pagar los productos" }))
      .toMatchObject({ scheduled: true, when: "2026-11-23T11:30:00.000Z" });
    const pending = await reminders.pendingFor(MARIA_CHAT);
    expect(pending.map((reminder) => [reminder.customerId, reminder.aboutDebt, reminder.requestedBy]))
      .toEqual([["id-1", true, "customer"], ["id-1", false, "customer"]]);
  });

  it("refuses the past, the middle of the night and too far ahead, and asks for a usable time", async () => {
    const { run, forCustomer, reminders } = await setUp();

    expect(String((await run(forCustomer, { date: "2026-11-21", time: "08:00", topic: "x" })).error)).toContain("already passed");
    expect(String((await run(forCustomer, { date: "2026-11-22", time: "05:00", topic: "x" })).error)).toContain("07:00 and 21:00");
    expect(String((await run(forCustomer, { date: "2027-03-01", time: "09:00", topic: "x" })).error)).toContain("60 days");
    expect(String((await run(forCustomer, { topic: "x" })).error)).toContain("in_minutes");
    expect(reminders.stored).toHaveLength(0);
  });

  it("limits how many pending reminders a chat can have", async () => {
    const { run, forCustomer } = await setUp();
    for (const minutes of [10, 20, 30]) {
      await run(forCustomer, { in_minutes: minutes, topic: "x" });
    }

    expect(String((await run(forCustomer, { in_minutes: 40, topic: "x" })).error)).toContain("maximum");
  });

  it("the owner schedules one for a customer by nickname, or for herself", async () => {
    const { run, forOwner, reminders } = await setUp();

    expect(await run(forOwner, { nickname: "maria", in_minutes: 60, topic: "que me debe las productos", about_debt: true }, OWNER_PHONE))
      .toMatchObject({ scheduled: true, for: "Maria" });
    expect(await run(forOwner, { in_minutes: 60, topic: "comprar café" }, OWNER_PHONE)).toMatchObject({ for: "you" });
    expect(await run(forOwner, { nickname: "pedro", in_minutes: 60, topic: "x" }, OWNER_PHONE)).toMatchObject({ result: expect.stringContaining("No conozco") });
    expect((await reminders.pendingFor(MARIA_CHAT)).map((r) => r.requestedBy)).toEqual(["owner"]);
    expect(await reminders.pendingFor(`${OWNER_PHONE}@s.whatsapp.net`)).toHaveLength(1);
  });

  it("a customer can cancel their pending reminders", async () => {
    const { run, forCustomer, cancel, reminders } = await setUp();
    await run(forCustomer, { in_minutes: 5, topic: "x" });

    expect(await run(cancel, {})).toEqual({ cancelled: 1 });
    expect(await reminders.pendingFor(MARIA_CHAT)).toEqual([]);
  });
});

describe("Sending reminders", () => {
  it("writes at the due time with the balance and its value in bolívares, only once", async () => {
    const { run, forCustomer, dispatcher, at } = await setUp();
    await run(forCustomer, { in_minutes: 5, topic: "pasarte el monto en bolívares", about_debt: true });
    const { sender, dispatcher: reminders } = dispatcher();

    at("2026-11-21T16:04:00Z");
    expect(await reminders.sendDue()).toBe(0);
    at("2026-11-21T16:05:30Z");
    expect(await reminders.sendDue()).toBe(1);
    expect(await reminders.sendDue()).toBe(0);
    expect(sender.textsTo(MARIA_CHAT)).toEqual([[
      "¡Buenas tardes, Maria! 👋 Como me pediste, te escribo para recordarte: pasarte el monto en bolívares.",
      "",
      "🧾 Tu saldo hoy:",
      "• € 15,00 (son Bs 15.136,05 a la tasa BCV de hoy)",
    ].join("\n")]);
  });

  it("says it comes from the owner when she asked for it", async () => {
    const { run, forOwner, dispatcher, at } = await setUp();
    await run(forOwner, { nickname: "Maria", date: "2026-11-23", time: "07:30", topic: "pasar a buscar tu pedido" }, OWNER_PHONE);
    const { sender, dispatcher: reminders } = dispatcher();

    at("2026-11-23T11:30:00Z");
    await reminders.sendDue();

    expect(sender.textsTo(MARIA_CHAT)).toEqual(["¡Buenos días, Maria! ☀️ Te escribo de parte de Ana para recordarte: pasar a buscar tu pedido."]);
  });

  it("does not write at night: an overdue reminder waits for the morning", async () => {
    const { run, forCustomer, dispatcher, at } = await setUp();
    await run(forCustomer, { date: "2026-11-21", time: "20:59", topic: "x" });
    const { sender, dispatcher: reminders } = dispatcher();

    at("2026-11-22T03:00:00Z"); // 23:00 en Caracas
    expect(await reminders.sendDue()).toBe(0);
    at("2026-11-22T11:00:00Z"); // 07:00
    expect(await reminders.sendDue()).toBe(1);
    expect(sender.sent).toHaveLength(1);
  });

  it("drops a payment reminder if the customer already paid", async () => {
    const { owner, run, forCustomer, dispatcher, at, reminders } = await setUp();
    await run(forCustomer, { in_minutes: 5, topic: "pagar", about_debt: true });
    await owner.say("abono Maria 15 eur");
    const { sender, dispatcher: send } = dispatcher();

    at("2026-11-21T16:06:00Z");

    expect(await send.sendDue()).toBe(0);
    expect(sender.sent).toEqual([]);
    expect(await reminders.pendingFor(MARIA_CHAT)).toEqual([]);
  });

  it("keeps it pending when WhatsApp is not connected, to retry", async () => {
    const { run, forCustomer, dispatcher, at, reminders } = await setUp();
    await run(forCustomer, { in_minutes: 5, topic: "x" });
    const { dispatcher: offline } = dispatcher(new ThrowingMessageSender(new WhatsAppNotConnected()) as never);

    at("2026-11-21T16:06:00Z");

    expect(await offline.sendDue()).toBe(0);
    expect(await reminders.pendingFor(MARIA_CHAT)).toHaveLength(1);
  });
});
