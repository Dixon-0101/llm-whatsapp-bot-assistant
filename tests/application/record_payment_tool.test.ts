import { describe, expect, it } from "vitest";
import { RecordPaymentTool } from "../../src/application/agent/tools/record_payment_tool.js";
import { CommandName } from "../../src/application/commands/command_name.js";
import { CustomerFinder } from "../../src/application/commands/customer_finder.js";
import type { RecordPaymentCommand } from "../../src/application/commands/record_payment_command.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { OWNER_TEXTS } from "../../src/config/owner_texts.js";
import { Currency } from "../../src/domain/currency.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";
import { buildOwnerHarness, OWNER_PHONE } from "../support/owner_harness.js";

async function setUp() {
  const harness = buildOwnerHarness();
  await harness.say("cliente 04241112233 Maria");
  await harness.say("venta Maria 5,82");
  const tool = new RecordPaymentTool(TOOL_DEFINITIONS.recordPayment,
    harness.commands.get(CommandName.RECORD_PAYMENT) as RecordPaymentCommand,
    new CustomerFinder(harness.customers, OWNER_TEXTS.unknownCustomer), new Set(Object.values(Currency)));
  let operations = 0;
  const message = makeIncomingMessage("si me llegó por 754 bs", "OWNER-CONFIRM", OWNER_PHONE);
  const run = (args: Record<string, unknown>) => tool.execute(args, { message, nextOperationId: () => `op-${++operations}` });
  return { ...harness, run };
}

describe("RecordPaymentTool (owner confirms a payment a customer reported)", () => {
  it("records it with its bank reference, converted with the BCV rate", async () => {
    const { run, ledger } = await setUp();

    const result = await run({ nickname: "Maria", amount: "754", currency: "VES", reference: "7249" });

    expect(result.result).toBe("Abono anotado ✅ Bs 754,00 = $ 0,82 (tasa BCV 1 USD = 918,77 Bs, del 20/11/2026). Maria debe: $ 5,00");
    expect((await ledger.findPaymentByReference("7249"))?.amount.toDecimalText()).toBe("0.82");
  });

  it("refuses the same reference twice", async () => {
    const { run } = await setUp();
    await run({ nickname: "Maria", amount: "754", currency: "VES", reference: "7249" });
    expect(String((await run({ nickname: "Maria", amount: "754", currency: "VES", reference: "7249" })).error))
      .toContain("already recorded");
  });

  it("explains an unknown customer to the model", async () => {
    const { run } = await setUp();
    expect(String((await run({ nickname: "Rosa", amount: "5", currency: "USD" })).result)).toContain("No conozco a *Rosa*");
  });
});
