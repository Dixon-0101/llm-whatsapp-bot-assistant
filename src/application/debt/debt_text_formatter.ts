import type { Customer } from "../../domain/customer.js";
import type { DebtStatement } from "../../domain/debt_statement.js";
import type { Money } from "../../domain/money.js";
import { renderTemplate } from "../text/render_template.js";
import type { DebtTexts } from "./debt_texts.js";
import type { MoneyFormatter } from "./money_formatter.js";

const LINE_BREAK = "\n";

export interface DebtTextFormatterDeps {
  readonly texts: DebtTexts;
  readonly money: MoneyFormatter;
  readonly businessName: string;
  readonly assistantName: string;
  readonly dates: Intl.DateTimeFormat;
}

/** Arma los textos de saldo para el cliente y para la dueña. */
export class DebtTextFormatter {
  constructor(private readonly deps: DebtTextFormatterDeps) {}

  customerIntro(customer: Customer): string {
    return this.render(this.deps.texts.customerIntro, customer);
  }

  customerDebt(customer: Customer, statement: DebtStatement, now: Date): string {
    const balances = statement.nonZeroBalances.map((money) => this.customerLine(money)).join(LINE_BREAK);
    return this.render(this.deps.texts.customerDebt, customer, { balances, date: this.deps.dates.format(now) });
  }

  customerSettled(customer: Customer): string {
    return this.render(this.deps.texts.customerSettled, customer);
  }

  /** "Saldo de Maria: $ 15,00 · Bs 300,00" o "Saldo de Maria: al día ✅". */
  ownerBalance(customer: Customer, statement: DebtStatement): string {
    if (statement.isSettled) {
      return this.render(this.deps.texts.ownerSettled, customer);
    }
    return this.render(this.deps.texts.ownerBalance, customer, { balances: this.ownerBalances(statement) });
  }

  ownerBalances(statement: DebtStatement): string {
    return this.joinOwnerAmounts(statement.nonZeroBalances);
  }

  joinOwnerAmounts(amounts: readonly Money[]): string {
    return amounts.map((money) => this.ownerAmount(money)).join(this.deps.texts.ownerBalanceSeparator);
  }

  private ownerAmount(money: Money): string {
    const amount = this.deps.money.formatAbsolute(money);
    return money.minorUnits < 0 ? `${amount}${this.deps.texts.ownerCreditSuffix}` : amount;
  }

  private customerLine(money: Money): string {
    const template = money.minorUnits < 0 ? this.deps.texts.customerCreditLine : this.deps.texts.customerBalanceLine;
    return renderTemplate(template, { amount: this.deps.money.formatAbsolute(money) });
  }

  private render(template: string, customer: Customer, extra: Record<string, string> = {}): string {
    return renderTemplate(template, {
      name: customer.nickname.value,
      business: this.deps.businessName,
      assistant: this.deps.assistantName,
      ...extra,
    });
  }
}
