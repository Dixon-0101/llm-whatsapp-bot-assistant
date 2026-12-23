import { describe, expect, it } from "vitest";
import { Currency } from "../../src/domain/currency.js";
import { DebtStatement } from "../../src/domain/debt_statement.js";
import { LedgerEntry } from "../../src/domain/ledger_entry.js";
import { LedgerEntryKind } from "../../src/domain/ledger_entry_kind.js";
import { Money } from "../../src/domain/money.js";

let sequence = 0;
function entry(kind: LedgerEntryKind, amount: string, currency: Currency): LedgerEntry {
  sequence += 1;
  return new LedgerEntry({
    id: `E${sequence}`,
    customerId: "C1",
    kind,
    amount: Money.parsePositive(amount, currency),
    note: null,
    createdAt: new Date(),
    sourceMessageId: `M${sequence}`,
  });
}
const sale = (amount: string, currency = Currency.USD) => entry(LedgerEntryKind.SALE, amount, currency);
const payment = (amount: string, currency = Currency.USD) => entry(LedgerEntryKind.PAYMENT, amount, currency);
const cents = (statement: DebtStatement) => statement.nonZeroBalances.map((m) => `${m.currency}:${m.minorUnits}`);

describe("DebtStatement", () => {
  it("subtracts payments from sales in each currency", () => {
    const statement = DebtStatement.fromEntries([sale("20"), payment("5"), sale("300", Currency.VES)]);
    expect(cents(statement)).toEqual(["USD:1500", "VES:30000"]);
  });

  it("is settled when every currency is at zero", () => {
    const statement = DebtStatement.fromEntries([sale("20"), payment("20")]);
    expect(statement.isSettled).toBe(true);
    expect(statement.fingerprint).toBe("");
  });

  it("keeps overpayments as a negative balance (credit)", () => {
    expect(cents(DebtStatement.fromEntries([sale("10"), payment("12")]))).toEqual(["USD:-200"]);
  });

  it("does not mix currencies: a payment in bolivares leaves the dollar debt intact", () => {
    const statement = DebtStatement.fromEntries([sale("10"), payment("500", Currency.VES)]);
    expect(cents(statement)).toEqual(["USD:1000", "VES:-50000"]);
  });

  it("lists balances in a stable order: USD, EUR, VES", () => {
    const statement = DebtStatement.fromEntries([sale("1", Currency.VES), sale("1", Currency.EUR), sale("1")]);
    expect(statement.nonZeroBalances.map((money) => money.currency)).toEqual(["USD", "EUR", "VES"]);
  });

  it("produces the same fingerprint for the same balances", () => {
    const first = DebtStatement.fromEntries([sale("10"), payment("2")]);
    const second = DebtStatement.fromEntries([sale("8")]);
    expect(first.fingerprint).toBe(second.fingerprint);
  });
});

describe("DebtStatement with payment reversals", () => {
  it("a reversal puts the reversed payment back on the debt", () => {
    const reversal = entry(LedgerEntryKind.PAYMENT_REVERSAL, "5", Currency.USD);
    const statement = DebtStatement.fromEntries([sale("8"), payment("5"), reversal]);
    expect(cents(statement)).toEqual(["USD:800"]);
  });
});
