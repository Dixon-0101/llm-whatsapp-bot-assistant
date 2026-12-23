import type { LedgerEntry } from "../../domain/ledger_entry.js";
import { PaymentEvidence } from "../../domain/payment_evidence.js";
import type { MoneyFormatter } from "../debt/money_formatter.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import { renderTemplate } from "../text/render_template.js";
import type { OwnerCommand } from "./owner_command.js";

export interface PendingPaymentsTexts {
  readonly usage: string;
  readonly none: string;
  // Marcador {lines}.
  readonly report: string;
  // Marcadores {name} {amount} {reference} {evidence}.
  readonly line: string;
  readonly evidence: Readonly<Record<PaymentEvidence, string>>;
}

/** "pendientes": los pagos que anotaron los clientes y la dueña todavía no confirma ni anula. */
export class PendingPaymentsCommand implements OwnerCommand {
  readonly usage: string;

  constructor(
    private readonly texts: PendingPaymentsTexts,
    private readonly ledger: LedgerRepository,
    private readonly customers: CustomerRepository,
    private readonly money: MoneyFormatter,
  ) {
    this.usage = texts.usage;
  }

  async execute(): Promise<string> {
    const payments = await this.ledger.unconfirmedPayments();
    if (payments.length === 0) {
      return this.texts.none;
    }
    const lines = await Promise.all(payments.map((payment) => this.line(payment)));
    return renderTemplate(this.texts.report, { lines: lines.join("\n") });
  }

  private async line(payment: LedgerEntry): Promise<string> {
    const customer = await this.customers.findById(payment.customerId);
    return renderTemplate(this.texts.line, {
      name: customer?.nickname.value ?? "?",
      amount: this.money.formatAbsolute(payment.amount),
      reference: payment.paymentReference ?? "",
      evidence: this.texts.evidence[payment.paymentEvidence ?? PaymentEvidence.CUSTOMER_WORD],
    });
  }
}
