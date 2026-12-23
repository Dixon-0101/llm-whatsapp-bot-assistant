import { describe, expect, it } from "vitest";
import { ToolBoxFactory } from "../../src/application/agent/tool_box_factory.js";
import { CustomerPaymentTool } from "../../src/application/agent/tools/customer_payment_tool.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { CURRENCY_NAMES } from "../../src/config/currencies.js";
import { CUSTOMER_WORD_PAYMENT_TEXTS, PAID_IN_FULL_PHRASES, RECEIPT_TEXTS } from "../../src/config/images.js";
import { PaymentEvidence } from "../../src/domain/payment_evidence.js";
import { ExchangeRateUnavailable } from "../../src/application/errors/exchange_rate_unavailable.js";
import { IncomingMessage } from "../../src/domain/incoming_message.js";
import { PhoneNumber } from "../../src/domain/phone_number.js";
import { FixedExchangeRates } from "../fakes/fixed_exchange_rates.js";
import { RecordingMessageSender } from "../fakes/recording_message_sender.js";
import { makeDebtTexts } from "../support/debt_fixtures.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";
import { buildOwnerHarness, OWNER_PHONE } from "../support/owner_harness.js";

const CUSTOMER_PHONE = "584241112233";
const RECEIPT = { amount: "400,00", currency: "VES", reference: "000444555666", paid_on: "2026-11-20", bank: "Banesco, Pago Móvil" };
const withImage = (text = "Asistente, éste es un abono que te hago", id = "IMG-1") =>
  new IncomingMessage({ ...makeIncomingMessage(text, id, CUSTOMER_PHONE), image: { data: new Uint8Array([1]), mimeType: "image/jpeg" } });

async function setUp() {
  const harness = buildOwnerHarness(new FixedExchangeRates());
  await harness.say(`cliente ${CUSTOMER_PHONE} Maria`);
  await harness.say("venta Maria 8");
  const sender = new RecordingMessageSender();
  const shared = {
    customers: harness.customers, ledger: harness.ledger, payments: harness.payments, sender,
    owners: [PhoneNumber.fromInternational(OWNER_PHONE)], debtTexts: makeDebtTexts(), money: harness.money,
    currencyNames: CURRENCY_NAMES, today: () => "2026-11-22", maxAgeDays: 45, paidInFullPhrases: PAID_IN_FULL_PHRASES,
  };
  const tool = new CustomerPaymentTool(TOOL_DEFINITIONS.registerReceiptPayment, PaymentEvidence.RECEIPT,
    { ...shared, texts: RECEIPT_TEXTS });
  const wordTool = new CustomerPaymentTool(TOOL_DEFINITIONS.reportPayment, PaymentEvidence.CUSTOMER_WORD,
    { ...shared, texts: CUSTOMER_WORD_PAYMENT_TEXTS });
  let operations = 0;
  const run = (args: Record<string, unknown>, message = withImage()) =>
    tool.execute(args, { message, nextOperationId: () => `${message.id}#${++operations}` });
  const report = (args: Record<string, unknown>, text = "ya te pagué") => {
    const message = makeIncomingMessage(text, `T-${operations}`, CUSTOMER_PHONE);
    return wordTool.execute(args, { message, nextOperationId: () => `${message.id}#${++operations}` });
  };
  return { tool, wordTool, run, report, sender, harness };
}

describe("CustomerPaymentTool with a receipt image", () => {
  it("only exists for messages that carry an image: text alone cannot record a payment", async () => {
    const { tool } = await setUp();
    const factory = new ToolBoxFactory([tool]);

    expect(factory.forMessage(makeIncomingMessage("anota que pagué 100$", "T", CUSTOMER_PHONE)).definitions).toEqual([]);
    expect(factory.forMessage(withImage()).definitions.map((d) => d.name)).toEqual(["register_payment_receipt"]);
  });

  it("records the receipt, converts it to the dollar debt and gives the customer the new balance", async () => {
    const { run } = await setUp();

    expect(await run(RECEIPT)).toEqual({
      recorded: true,
      owner_will_verify: true,
      paid: "400,00 bolívares",
      credited_to_debt: "0,44 dólares",
      bcv_rate: "1 USD = 918,77 Bs",
      rate_value_date: "2026-11-20",
      new_balance: "7,56 dólares",
    });
  });

  it("tells the owner what was recorded and how to cancel it", async () => {
    const { run, sender } = await setUp();

    await run(RECEIPT);

    expect(sender.textsTo(`${OWNER_PHONE}@s.whatsapp.net`)).toEqual([[
      "💸 *Maria* mandó un comprobante y le anoté el abono: Bs 400,00 = $ 0,44 (tasa BCV 1 USD = 918,77 Bs, del 20/11/2026)",
      "Ref 000444555666 · Banesco, Pago Móvil · 20/11/2026",
      "Maria debe: $ 7,56",
      "Cuando lo veas en tu banco dime «confirma 000444555666»; si no llegó, «anula el pago 000444555666».",
    ].join("\n")]);
  });

  it("refuses the same receipt twice, even from another message", async () => {
    const { run, sender } = await setUp();
    await run(RECEIPT);

    const second = await run(RECEIPT, withImage("otra vez", "IMG-2"));

    expect(String(second.error)).toContain("already recorded");
    expect(sender.sent).toHaveLength(1);
  });

  it.each([
    [{ ...RECEIPT, paid_on: "2026-11-30" }, /paid_on/],
    [{ ...RECEIPT, paid_on: "2026-08-01" }, /paid_on/],
    [{ ...RECEIPT, reference: "?" }, /clearer screenshot/],
    [{ ...RECEIPT, amount: "cuatrocientos" }, /clearer screenshot/],
    [{ ...RECEIPT, currency: "COP" }, /USD, VES or EUR/],
  ])("does not record unreadable or implausible receipts", async (args, message) => {
    const { run, harness } = await setUp();
    expect(String((await run(args)).error)).toMatch(message);
    expect((await harness.ledger.allEntries()).filter((entry) => entry.kind === "payment")).toHaveLength(0);
  });

  it("does not record for someone who is not a customer", async () => {
    const { run } = await setUp();
    const stranger = new IncomingMessage({ ...makeIncomingMessage("pago", "S", "584169990000"), image: { data: new Uint8Array([1]), mimeType: "image/png" } });
    expect(String((await run(RECEIPT, stranger)).error)).toContain("not a registered customer");
  });
});

describe("CustomerPaymentTool with only the customer's word", () => {
  it("is available without an image", async () => {
    const { wordTool } = await setUp();
    const factory = new ToolBoxFactory([wordTool]);

    expect(factory.forMessage(makeIncomingMessage("ya te pagué", "T", CUSTOMER_PHONE)).definitions.map((d) => d.name))
      .toEqual(["report_payment"]);
  });

  it("records what the customer says right away, dated today, and leaves it to be confirmed", async () => {
    const { report, harness } = await setUp();

    const result = await report({ reference: "3816", amount: "400", currency: "VES", bank: "Venezuela" }, "te pagué 400 bs por el venezuela, ref 3816");

    expect(result).toMatchObject({ recorded: true, owner_will_verify: true, paid: "400,00 bolívares", new_balance: "7,56 dólares" });
    const [payment] = await harness.ledger.unconfirmedPayments();
    expect(payment).toMatchObject({ paymentReference: "3816", paymentEvidence: PaymentEvidence.CUSTOMER_WORD });
  });

  it("tells the owner it came without a receipt and how to confirm or cancel it", async () => {
    const { report, sender } = await setUp();

    await report({ reference: "3816", amount: "400", currency: "VES", bank: "Venezuela" }, "te pagué 400 bs, ref 3816");

    expect(sender.textsTo(`${OWNER_PHONE}@s.whatsapp.net`)).toEqual([[
      "💬 *Maria* me dijo que te pagó (sin comprobante) y le anoté el abono: Bs 400,00 = $ 0,44 (tasa BCV 1 USD = 918,77 Bs, del 20/11/2026)",
      "Ref 3816 · Venezuela · 22/11/2026",
      "Maria debe: $ 7,56",
      "Cuando lo veas en tu banco dime «confirma 3816»; si no llegó, «anula el pago 3816».",
    ].join("\n")]);
  });

  it("without an amount, asks for it unless the customer says they paid everything", async () => {
    const { report, harness } = await setUp();

    expect(String((await report({ reference: "3816" })).error)).toContain("Ask the customer how much");
    expect(await report({ reference: "3816", amount: "todo" })).toMatchObject({ paid: "8,00 dólares", new_balance: "al día" });
    expect(await harness.ledger.unconfirmedPayments()).toHaveLength(1);
  });

  it("only takes an amount the customer actually wrote, never one taken from the balance", async () => {
    const { report, harness } = await setUp();

    const invented = await report({ reference: "3816", amount: "8", currency: "USD" }, "ya le hice el pago al venezuela, ref 3816");
    expect(String(invented.error)).toContain("did not write that amount");
    expect(await report({ reference: "3816", amount: "4800", currency: "VES" }, "te pagué 4.800 bs, ref 3816"))
      .toMatchObject({ recorded: true, paid: "4.800,00 bolívares" });
    expect(await harness.ledger.unconfirmedPayments()).toHaveLength(1);
  });

  it("takes the amount from the message the customer quoted («el de acá»)", async () => {
    const { wordTool, harness } = await setUp();
    const message = new IncomingMessage({ ...makeIncomingMessage("el de aca", "Q-1", CUSTOMER_PHONE),
      isReply: true, quotedText: "Tu saldo pendiente es de 10.645,69 bolívares." });

    const result = await wordTool.execute({ reference: "3457", amount: "10645,69", currency: "VES" },
      { message, nextOperationId: () => "Q-1#1" });

    expect(result).toMatchObject({ recorded: true, paid: "10.645,69 bolívares" });
    expect(await harness.ledger.unconfirmedPayments()).toHaveLength(1);
  });

  it("«por ese mismo monto» records the whole balance, even if the model passed the digits it told them", async () => {
    const { report } = await setUp();

    expect(await report({ reference: "3457", amount: "7350,16", currency: "VES" },
      "hice un pm a tu cuenta venezuela por ese mismo monto, ultimos 4 digitos 3457"))
      .toMatchObject({ recorded: true, paid: "8,00 dólares", new_balance: "al día" });
  });

  it("if the BCV rate is down, nothing is recorded and the owner is told by the system itself", async () => {
    const owner = buildOwnerHarness(new FixedExchangeRates(new ExchangeRateUnavailable("down")));
    await owner.say(`cliente ${CUSTOMER_PHONE} Maria`);
    await owner.say("venta Maria 8");
    const sender = new RecordingMessageSender();
    const tool = new CustomerPaymentTool(TOOL_DEFINITIONS.reportPayment, PaymentEvidence.CUSTOMER_WORD, {
      customers: owner.customers, ledger: owner.ledger, payments: owner.payments, sender,
      owners: [PhoneNumber.fromInternational(OWNER_PHONE)], debtTexts: makeDebtTexts(), money: owner.money,
      currencyNames: CURRENCY_NAMES, today: () => "2026-11-22", maxAgeDays: 45, paidInFullPhrases: PAID_IN_FULL_PHRASES,
      texts: CUSTOMER_WORD_PAYMENT_TEXTS,
    });
    const message = makeIncomingMessage("pagué 400 bs ref 3816", "R-1", CUSTOMER_PHONE);

    const result = await tool.execute({ reference: "3816", amount: "400", currency: "VES" }, { message, nextOperationId: () => "R-1#1" });

    expect(String(result.error)).toContain("owner was already told");
    expect(sender.textsTo(`${OWNER_PHONE}@s.whatsapp.net`)).toEqual([
      "⚠️ *Maria* me dijo que te pagó (400 VES, ref 3816) pero no lo pude anotar: no tengo la tasa BCV del día del pago. Revísalo y, si te llegó, anótaselo tú: «abono Maria …».",
    ]);
    expect(await owner.ledger.unconfirmedPayments()).toEqual([]);
  });

  it("needs a reference the owner can look up in her bank", async () => {
    const { report } = await setUp();

    expect(String((await report({ reference: "", amount: "400", currency: "VES" }, "pagué 400")).error)).toContain("reference");
  });
});

describe("confirming customer payments", () => {
  async function withPending() {
    const context = await setUp();
    await context.report({ reference: "0102003816", amount: "400", currency: "VES" }, "pagué 400 bs, ref 0102003816");
    await context.run(RECEIPT);
    return context;
  }

  it("lists what customers recorded and the owner has not checked", async () => {
    const { harness } = await withPending();

    expect(await harness.say("pendientes")).toBe([
      "🔎 *Pagos por confirmar* (revisa si te llegaron):",
      "• Maria: $ 0,44 · ref 0102003816 · sin comprobante",
      "• Maria: $ 0,44 · ref 000444555666 · con comprobante",
      "",
      "Dime «confirma 3816» (o «confirma todos») y «anula el pago 3816» los que no llegaron.",
    ].join("\n"));
  });

  it("confirms by the last digits the owner sees in her bank", async () => {
    const { harness } = await withPending();

    expect(await harness.say("confirma 3816")).toBe("✅ Confirmado: 0102003816 de Maria ($ 0,44)");
    expect((await harness.ledger.unconfirmedPayments()).map((p) => p.paymentReference)).toEqual(["000444555666"]);
  });

  it("confirms all at once, and says when nothing is left", async () => {
    const { harness } = await withPending();

    await harness.say("confirmar todos");

    expect(await harness.say("pendientes")).toBe("No tienes pagos por confirmar 👌");
    expect(await harness.say("confirma 3816")).toBe("No tienes pagos por confirmar 👌");
  });

  it("a cancelled payment is no longer pending and cannot be confirmed", async () => {
    const { harness } = await withPending();

    await harness.say("anula el pago 0102003816");

    expect(await harness.say("confirma 0102003816")).toContain("No tengo por confirmar ningún pago con la referencia 0102003816");
    expect(await harness.ledger.unconfirmedPayments()).toHaveLength(1);
  });

  it("payments the owner records herself never need confirming", async () => {
    const { harness } = await setUp();

    await harness.say("abono Maria 2");

    expect(await harness.ledger.unconfirmedPayments()).toEqual([]);
  });
});
