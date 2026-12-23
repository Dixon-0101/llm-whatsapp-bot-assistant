import { Currency } from "../../domain/currency.js";
import type { Customer } from "../../domain/customer.js";
import { DebtStatement } from "../../domain/debt_statement.js";
import type { LedgerEntry } from "../../domain/ledger_entry.js";
import { Money } from "../../domain/money.js";
import type { DebtTextFormatter } from "../debt/debt_text_formatter.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import { renderTemplate } from "../text/render_template.js";
import type { OwnerCommand } from "./owner_command.js";
import type { OwnerTexts } from "./owner_texts.js";

const LINE_BREAK = "\n";

interface CustomerDebt {
  readonly customer: Customer;
  readonly statement: DebtStatement;
}

/** "deudas": cuánto hay en la calle por moneda y quién debe qué. */
export class ListDebtsCommand implements OwnerCommand {
  readonly usage: string;

  constructor(
    private readonly customers: CustomerRepository,
    private readonly ledger: LedgerRepository,
    private readonly debtTexts: DebtTextFormatter,
    private readonly texts: OwnerTexts,
  ) {
    this.usage = texts.usageListDebts;
  }

  async execute(): Promise<string> {
    const debts = await this.outstandingDebts();
    if (debts.length === 0) {
      return this.texts.noDebts;
    }
    const lines = debts.map(({ customer, statement }) =>
      renderTemplate(this.texts.debtsReportLine, {
        name: customer.nickname.value,
        balance: this.debtTexts.ownerBalances(statement),
      }));
    return renderTemplate(this.texts.debtsReport, {
      totals: this.debtTexts.joinOwnerAmounts(totalOwed(debts)),
      lines: lines.join(LINE_BREAK),
    });
  }

  private async outstandingDebts(): Promise<CustomerDebt[]> {
    const entriesByCustomer = groupByCustomer(await this.ledger.allEntries());
    return (await this.customers.listAll())
      .map((customer) => ({
        customer,
        statement: DebtStatement.fromEntries(entriesByCustomer.get(customer.id) ?? []),
      }))
      .filter(({ statement }) => !statement.isSettled)
      .sort((left, right) => left.customer.nickname.key.localeCompare(right.customer.nickname.key));
  }
}

function groupByCustomer(entries: readonly LedgerEntry[]): Map<string, LedgerEntry[]> {
  const groups = new Map<string, LedgerEntry[]>();
  for (const entry of entries) {
    groups.set(entry.customerId, [...(groups.get(entry.customerId) ?? []), entry]);
  }
  return groups;
}

// "En la calle" suma solo lo que deben; los saldos a favor no restan.
function totalOwed(debts: readonly CustomerDebt[]): Money[] {
  return Object.values(Currency)
    .map((currency) => debts
      .flatMap(({ statement }) => statement.nonZeroBalances)
      .filter((money) => money.currency === currency && money.minorUnits > 0)
      .reduce((total, money) => total.add(money), Money.zero(currency)))
    .filter((total) => !total.isZero());
}
