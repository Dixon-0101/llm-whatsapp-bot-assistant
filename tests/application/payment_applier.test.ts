import { describe, expect, it } from "vitest";
import { DuplicatePaymentReference } from "../../src/application/errors/duplicate_payment_reference.js";
import { Currency } from "../../src/domain/currency.js";
import { DebtStatement } from "../../src/domain/debt_statement.js";
import { Money } from "../../src/domain/money.js";
import { PaymentReference } from "../../src/domain/payment_reference.js";
import { FixedExchangeRates } from "../fakes/fixed_exchange_rates.js";
import { buildOwnerHarness } from "../support/owner_harness.js";

async function setUp(rates = new FixedExchangeRates()) {
  const harness = buildOwnerHarness(rates);
  await harness.say("cliente 04241112233 Maria");
  await harness.say("venta Maria 8");
  const customer = (await harness.customers.listAll())[0];
  const balance = async () => DebtStatement.fromEntries(await harness.ledger.entriesFor(customer.id)).fingerprint;
  return { ...harness, customer, balance, rates };
}

describe("PaymentApplier", () => {
  it("converts a bolívar payment to the dollar debt with the BCV rate of the payment day", async () => {
    const { payments, customer, balance, rates } = await setUp();

    const applied = await payments.apply({
      customer, paid: Money.parsePositive("400", Currency.VES), paidOn: "2026-11-20",
      reference: PaymentReference.from("000444555666"), note: "Banesco", operationId: "OP-1",
    });

    expect(rates.requests[0]).toEqual({ currency: Currency.USD, on: "2026-11-20" });
    expect(applied.recorded.toDecimalText()).toBe("0.44");
    expect(applied.recorded.currency).toBe(Currency.USD);
    expect(await balance()).toBe("USD:756");
  });

  it("keeps the payment currency when the customer owes in it", async () => {
    const { payments, customer, balance, rates } = await setUp();

    await payments.apply({
      customer, paid: Money.parsePositive("5", Currency.USD), paidOn: null, reference: null, note: null, operationId: "OP-2",
    });

    expect(rates.requests).toHaveLength(0);
    expect(await balance()).toBe("USD:300");
  });

  it("keeps a payment with nothing owed as credit in its own currency", async () => {
    const { payments, customer, balance, say } = await setUp();
    await say("abono Maria 8");

    await payments.apply({
      customer, paid: Money.parsePositive("100", Currency.VES), paidOn: null, reference: null, note: null, operationId: "OP-3",
    });

    expect(await balance()).toBe("VES:-10000");
  });

  it("refuses the same receipt reference twice", async () => {
    const { payments, customer } = await setUp();
    const request = {
      customer, paid: Money.parsePositive("400", Currency.VES), paidOn: "2026-11-20",
      reference: PaymentReference.from("0004-4455 5666"), note: null,
    };
    await payments.apply({ ...request, operationId: "OP-A" });

    await expect(payments.apply({ ...request, operationId: "OP-B" })).rejects.toBeInstanceOf(DuplicatePaymentReference);
  });

  it("records a tiny payment in its own currency instead of a zero abono", async () => {
    const { payments, customer } = await setUp();

    const applied = await payments.apply({
      customer, paid: Money.parsePositive("1", Currency.VES), paidOn: null, reference: null, note: null, operationId: "OP-4",
    });

    expect(applied.conversion).toBeNull();
    expect(applied.recorded.currency).toBe(Currency.VES);
  });
});

describe("Owner payment commands", () => {
  it("tells the owner the rate used when a payment is converted", async () => {
    const { say } = await setUp();
    expect(await say("abono Maria 400 bs")).toBe(
      "Abono anotado ✅ Bs 400,00 = $ 0,44 (tasa BCV 1 USD = 918,77 Bs, del 20/11/2026). Maria debe: $ 7,56",
    );
  });

  it("reverses a payment that did not arrive, only once, by its reference", async () => {
    const { say, payments, customer, balance } = await setUp();
    await payments.apply({
      customer, paid: Money.parsePositive("5", Currency.USD), paidOn: null,
      reference: PaymentReference.from("000444555666"), note: null, operationId: "OP-5",
    });

    expect(await say("anula el pago 0004 4455 5666")).toContain("anulé el pago 000444555666 de Maria ($ 5,00)");
    expect(await balance()).toBe("USD:800");
    expect(await say("anular 000444555666")).toBe("El pago 000444555666 ya estaba anulado 👌");
    expect(await say("anular 999999")).toBe("No encontré ningún pago con la referencia 999999 🤔");
  });

  it("restores a payment cancelled by mistake, keeping its reference, only once", async () => {
    const { say, payments, customer, balance, ledger } = await setUp();
    await payments.apply({
      customer, paid: Money.parsePositive("5", Currency.USD), paidOn: null,
      reference: PaymentReference.from("059131442787"), note: null, operationId: "OP-6",
    });
    await say("anular 059131442787");

    expect(await say("restaura el pago 059131442787")).toBe(
      "Listo, restauré el pago 059131442787 de Maria ($ 5,00): vuelve a contar ✅ Maria debe: $ 3,00",
    );
    expect(await balance()).toBe("USD:300");
    expect((await ledger.allEntries()).filter((e) => e.paymentReference === "059131442787").map((e) => e.kind))
      .toEqual(["payment", "payment_reversal", "payment_restoration"]);
    expect(await say("restaurar 059131442787")).toBe("El pago 059131442787 ya estaba restaurado 👌");
    expect(await say("anular 059131442787")).toContain("ya se anuló y se restauró una vez");
  });

  it("does not restore a payment that was never cancelled", async () => {
    const { say, payments, customer } = await setUp();
    await payments.apply({
      customer, paid: Money.parsePositive("5", Currency.USD), paidOn: null,
      reference: PaymentReference.from("111122223333"), note: null, operationId: "OP-7",
    });
    expect(await say("restaurar 111122223333")).toBe("El pago 111122223333 no está anulado: no hay nada que restaurar 👌");
  });
});
