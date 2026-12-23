import { InvalidPaymentReference } from "../../domain/invalid_payment_reference.js";
import type { LedgerEntry } from "../../domain/ledger_entry.js";
import type { MoneyFormatter } from "../debt/money_formatter.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import { renderTemplate } from "../text/render_template.js";
import type { CommandInput } from "./command_input.js";
import type { OwnerCommand } from "./owner_command.js";

const ALL_WORDS = new Set(["todos", "todo", "todas"]);
const SEPARATORS = /[\s,;.\-/]+/;
const MIN_SUFFIX_DIGITS = 4;

export interface ConfirmPaymentsTexts {
  readonly usage: string;
  readonly nothingPending: string;
  // Marcador {lines}.
  readonly confirmed: string;
  // Marcadores {name} {amount} {reference}.
  readonly line: string;
  // Marcador {reference}.
  readonly notPending: string;
  readonly ambiguous: string;
}

export interface ConfirmPaymentsDeps {
  readonly ledger: LedgerRepository;
  readonly customers: CustomerRepository;
  readonly money: MoneyFormatter;
  readonly now: () => Date;
}

/**
 * "confirmar 3816 000444555666" o "confirmar todos": la dueña dice qué pagos de clientes le llegaron.
 * Acepta la referencia completa o sus últimos dígitos (en el banco a veces solo se ven los últimos 4).
 * Los que no llegaron se anulan con "anular".
 */
export class ConfirmPaymentsCommand implements OwnerCommand {
  readonly usage: string;

  constructor(
    private readonly texts: ConfirmPaymentsTexts,
    private readonly deps: ConfirmPaymentsDeps,
  ) {
    this.usage = texts.usage;
  }

  async execute({ args }: CommandInput): Promise<string> {
    const words = args.flatMap((arg) => arg.split(SEPARATORS)).filter(Boolean);
    const wantsAll = words.some((word) => ALL_WORDS.has(word.toLowerCase()));
    const references = words.filter((word) => /\d/.test(word)).map((word) => word.toUpperCase());
    if (!wantsAll && references.length === 0) {
      // El runner responde con cómo se usa.
      throw new InvalidPaymentReference();
    }
    const pending = await this.deps.ledger.unconfirmedPayments();
    if (pending.length === 0) {
      return this.texts.nothingPending;
    }
    const lines = wantsAll
      ? await Promise.all(pending.map((payment) => this.confirm(payment)))
      : await Promise.all(references.map((reference) => this.confirmReference(reference, pending)));
    return renderTemplate(this.texts.confirmed, { lines: lines.join("\n") });
  }

  private async confirmReference(reference: string, pending: readonly LedgerEntry[]): Promise<string> {
    const exact = pending.find((payment) => payment.paymentReference === reference);
    const bySuffix = reference.length >= MIN_SUFFIX_DIGITS
      ? pending.filter((payment) => payment.paymentReference?.endsWith(reference))
      : [];
    if (!exact && bySuffix.length > 1) {
      return renderTemplate(this.texts.ambiguous, { reference });
    }
    const payment = exact ?? bySuffix[0];
    if (!payment) {
      return renderTemplate(this.texts.notPending, { reference });
    }
    return this.confirm(payment);
  }

  private async confirm(payment: LedgerEntry): Promise<string> {
    const reference = payment.paymentReference ?? "";
    const confirmed = await this.deps.ledger.confirmPayment(reference, this.deps.now());
    if (!confirmed) {
      return renderTemplate(this.texts.notPending, { reference });
    }
    const customer = await this.deps.customers.findById(payment.customerId);
    return renderTemplate(this.texts.line, {
      name: customer?.nickname.value ?? "?",
      amount: this.deps.money.formatAbsolute(payment.amount),
      reference,
    });
  }
}
