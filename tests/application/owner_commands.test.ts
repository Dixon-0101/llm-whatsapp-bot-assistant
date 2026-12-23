import { describe, expect, it } from "vitest";
import { OWNER_TEXTS } from "../../src/config/owner_texts.js";
import { buildOwnerHarness, NO_WHATSAPP_PHONE } from "../support/owner_harness.js";

describe("Owner commands", () => {
  it("registers a customer and confirms with a masked phone", async () => {
    const { say, customers } = buildOwnerHarness();

    const reply = await say("cliente 0424-111.22.33 Maria");

    expect(reply).toBe("Listo, ya tengo a *Maria* (…2233) ✅");
    expect((await customers.listAll()).map((customer) => customer.phone.digits)).toEqual(["584241112233"]);
  });

  it("refuses a phone without whatsapp", async () => {
    const { say } = buildOwnerHarness();
    expect(await say(`cliente ${NO_WHATSAPP_PHONE} Pedro`)).toContain("no tiene WhatsApp");
  });

  it("refuses a repeated nickname, ignoring accents and case", async () => {
    const { say } = buildOwnerHarness();
    await say("cliente 04241112233 María");
    expect(await say("cliente 04245556677 maria")).toContain("Ya tengo a alguien que se llama");
  });

  it("records a sale, publishes debt.changed and answers with the balance", async () => {
    const { say, debtChanges } = buildOwnerHarness();
    await say("cliente 04241112233 Maria");

    const reply = await say("venta maria 15,50 cuadernos");

    expect(reply).toBe("Anotado ✅ Maria debe: $ 15,50");
    expect(debtChanges).toHaveLength(1);
  });

  it("keeps each currency apart in the balance", async () => {
    const { say } = buildOwnerHarness();
    await say("cliente 04241112233 Maria");
    await say("venta Maria 20");
    await say("venta Maria 1.500 bs");

    expect(await say("abono Maria 5 usd")).toBe("Abono anotado ✅ Maria debe: $ 15,00 · Bs 1.500,00");
  });

  it("says the customer is up to date when the debt is paid", async () => {
    const { say } = buildOwnerHarness();
    await say("cliente 04241112233 Maria");
    await say("venta Maria 10");

    expect(await say("abono Maria 10")).toBe("Abono anotado ✅ Maria está al día ✅");
  });

  it("does not record the same message twice", async () => {
    const { say, ledger, debtChanges } = buildOwnerHarness();
    await say("cliente 04241112233 Maria");

    await say("venta Maria 10", "SAME-MESSAGE");
    const second = await say("venta Maria 10", "SAME-MESSAGE");

    expect(second).toBe(OWNER_TEXTS.entryAlreadyRecorded);
    expect(await ledger.allEntries()).toHaveLength(1);
    expect(debtChanges).toHaveLength(1);
  });

  it("explains how to register an unknown customer", async () => {
    const { say } = buildOwnerHarness();
    expect(await say("venta Rosa 10")).toBe("No conozco a *Rosa* 🤔. Regístramelo primero: cliente 0412-1234567 Rosa");
  });

  it("shows the usage when the amount is wrong", async () => {
    const { say } = buildOwnerHarness();
    await say("cliente 04241112233 Maria");
    expect(await say("venta Maria quince")).toContain(OWNER_TEXTS.usageRecordSale);
  });

  it("reports the total owed and who owes it, ignoring customers up to date", async () => {
    const { say } = buildOwnerHarness();
    await say("cliente 04241112233 Maria");
    await say("cliente 04245556677 Ana");
    await say("cliente 04247778899 Luis");
    await say("venta Maria 10");
    await say("venta Ana 5");
    await say("venta Ana 200 bs");
    await say("venta Luis 7");
    await say("abono Luis 7");

    expect(await say("deudas")).toBe(
      "📊 *Tienes en la calle:* $ 15,00 · Bs 200,00\n\n• Ana: $ 5,00 · Bs 200,00\n• Maria: $ 10,00",
    );
  });

  it("answers with the help for anything that is not a command", async () => {
    const { say } = buildOwnerHarness();
    expect(await say("hola, cómo vas?")).toBe(OWNER_TEXTS.help);
  });
});
