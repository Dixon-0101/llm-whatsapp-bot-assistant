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

export interface ReversePaymentTexts {
  readonly usage: string;
  // Marcador {reference}.
  readonly notFound: string;
  readonly alreadyReversed: string;
  // Ya se anuló y se restauró una vez: no se puede volver a anular por referencia.
  readonly reversedAndRestored: string;
  // Marcadores {reference} {name} {amount} {balance}.
  readonly reversed: string;
}

export interface ReversePaymentDeps {
  readonly customers: CustomerRepository;
  readonly ledger: LedgerRepository;
  readonly debtTexts: DebtTextFormatter;
  readonly money: MoneyFormatter;
  readonly events: EventBus;
  readonly now: () => Date;
  readonly newId?: () => string;
}

/**
 * "anular 000444555666": anula un pago que no llegó (p. ej. un comprobante falso). No borra nada: agrega un
 * movimiento que devuelve la deuda, y el saldo fijado del cliente se actualiza solo.
 */
export class ReversePaymentCommand implements OwnerCommand {
  readonly usage: string;

  constructor(
    private readonly texts: ReversePaymentTexts,
    private readonly deps: ReversePaymentDeps,
  ) {
    this.usage = texts.usage;
  }

  async execute({ args, operationId }: CommandInput): Promise<string> {
    // Solo las palabras con dígitos: "anula el pago 0004 4455" → "00044455".
    const reference = PaymentReference.from(args.filter((word) => /\d/.test(word)).join(""));
    const payment = await this.deps.ledger.findPaymentByReference(reference.value);
    if (!payment) {
      throw new CommandRejected(renderTemplate(this.texts.notFound, { reference: reference.value }));
    }
    if (await this.deps.ledger.isReversed(reference.value)) {
      const template = (await this.deps.ledger.isRestored(reference.value))
        ? this.texts.reversedAndRestored
        : this.texts.alreadyReversed;
      throw new CommandRejected(renderTemplate(template, { reference: reference.value }));
    }
    await this.deps.ledger.record(new LedgerEntry({
      id: (this.deps.newId ?? randomUUID)(),
      customerId: payment.customerId,
      kind: LedgerEntryKind.PAYMENT_REVERSAL,
      amount: payment.amount,
      note: null,
      createdAt: this.deps.now(),
      sourceMessageId: operationId,
      paymentReference: reference.value,
    }));
    await this.deps.events.publish(EventName.DEBT_CHANGED, { customerId: payment.customerId, reversal: true });
    return this.reply(reference.value, payment.customerId, this.deps.money.formatAbsolute(payment.amount));
  }

  private async reply(reference: string, customerId: string, amount: string): Promise<string> {
    const customer = await this.deps.customers.findById(customerId);
    if (!customer) {
      return renderTemplate(this.texts.reversed, { reference, name: "?", amount, balance: "" });
    }
    const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(customerId));
    return renderTemplate(this.texts.reversed, {
      reference,
      name: customer.nickname.value,
      amount,
      balance: this.deps.debtTexts.ownerBalance(customer, statement),
    });
  }
}
