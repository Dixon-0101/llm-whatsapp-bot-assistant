import { randomUUID } from "node:crypto";
import { DebtStatement } from "../../domain/debt_statement.js";
import { LedgerEntry } from "../../domain/ledger_entry.js";
import { LedgerEntryKind } from "../../domain/ledger_entry_kind.js";
import { PaymentReference } from "../../domain/payment_reference.js";
import type { DebtTextFormatter } from "../debt/debt_text_formatter.js";
import type { MoneyFormatter } from "../debt/money_formatter.js";
import type { EventBus } from "../events/event_bus.js";
import { EventName } from "../events/event_name.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import { renderTemplate } from "../text/render_template.js";
import type { CommandInput } from "./command_input.js";
import { CommandRejected } from "./command_rejected.js";
import type { OwnerCommand } from "./owner_command.js";

export interface RestorePaymentTexts {
  readonly usage: string;
  // Marcador {reference}.
  readonly notFound: string;
  readonly notReversed: string;
  readonly alreadyRestored: string;
  // Marcadores {reference} {name} {amount} {balance}.
  readonly restored: string;
}

export interface RestorePaymentDeps {
  readonly customers: CustomerRepository;
  readonly ledger: LedgerRepository;
  readonly debtTexts: DebtTextFormatter;
  readonly money: MoneyFormatter;
  readonly events: EventBus;
  readonly now: () => Date;
  readonly newId?: () => string;
}

/**
 * "restaurar 059131442787": deshace una anulación hecha por error. El pago vuelve a contar con su misma
 * referencia (no un abono suelto sin referencia), así el historial queda enlazado: pago → anulación → restauración.
 */
export class RestorePaymentCommand implements OwnerCommand {
  readonly usage: string;

  constructor(
    private readonly texts: RestorePaymentTexts,
    private readonly deps: RestorePaymentDeps,
  ) {
    this.usage = texts.usage;
  }

  async execute({ args, operationId }: CommandInput): Promise<string> {
    // Solo las palabras con dígitos: "restaura el pago 0591 3144" → "05913144".
    const reference = PaymentReference.from(args.filter((word) => /\d/.test(word)).join(""));
    const payment = await this.deps.ledger.findPaymentByReference(reference.value);
    const reject = (template: string) => new CommandRejected(renderTemplate(template, { reference: reference.value }));
    if (!payment) {
      throw reject(this.texts.notFound);
    }
    if (!(await this.deps.ledger.isReversed(reference.value))) {
      throw reject(this.texts.notReversed);
    }
    if (await this.deps.ledger.isRestored(reference.value)) {
      throw reject(this.texts.alreadyRestored);
    }
    await this.deps.ledger.record(new LedgerEntry({
      id: (this.deps.newId ?? randomUUID)(),
      customerId: payment.customerId,
      kind: LedgerEntryKind.PAYMENT_RESTORATION,
      amount: payment.amount,
      note: null,
      createdAt: this.deps.now(),
      sourceMessageId: operationId,
      paymentReference: reference.value,
    }));
    await this.deps.events.publish(EventName.DEBT_CHANGED, { customerId: payment.customerId });
    const customer = await this.deps.customers.findById(payment.customerId);
    const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(payment.customerId));
    return renderTemplate(this.texts.restored, {
      reference: reference.value,
      name: customer?.nickname.value ?? "?",
      amount: this.deps.money.formatAbsolute(payment.amount),
      balance: customer ? this.deps.debtTexts.ownerBalance(customer, statement) : "",
    });
  }
}
