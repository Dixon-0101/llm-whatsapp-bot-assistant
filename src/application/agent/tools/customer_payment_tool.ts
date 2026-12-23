import { ChatId } from "../../../domain/chat_id.js";
import type { Currency } from "../../../domain/currency.js";
import type { Customer } from "../../../domain/customer.js";
import { DebtStatement } from "../../../domain/debt_statement.js";
import { DomainError } from "../../../domain/domain_error.js";
import type { IncomingMessage } from "../../../domain/incoming_message.js";
import { MessageText } from "../../../domain/message_text.js";
import { Money } from "../../../domain/money.js";
import { OutgoingMessage } from "../../../domain/outgoing_message.js";
import { PaymentEvidence } from "../../../domain/payment_evidence.js";
import { PaymentReference } from "../../../domain/payment_reference.js";
import type { PhoneNumber } from "../../../domain/phone_number.js";
import type { AppliedPayment } from "../../debt/applied_payment.js";
import type { DebtTextFormatter } from "../../debt/debt_text_formatter.js";
import type { MoneyFormatter } from "../../debt/money_formatter.js";
import type { PaymentApplier } from "../../debt/payment_applier.js";
import { DuplicatePaymentReference } from "../../errors/duplicate_payment_reference.js";
import { ExchangeRateUnavailable } from "../../errors/exchange_rate_unavailable.js";
import type { CustomerRepository } from "../../ports/customer_repository.js";
import type { LedgerRepository } from "../../ports/ledger_repository.js";
import type { MessageSender } from "../../ports/message_sender.js";
import { formatIsoDate } from "../../text/format_iso_date.js";
import { renderTemplate } from "../../text/render_template.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolContext } from "../tool_context.js";
import type { ToolDefinition } from "../tool_definition.js";
import { textArg } from "./command_tool.js";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
// El modelo pasa "todo" cuando el cliente dice que pagó todo lo que debía.
const WHOLE_BALANCE = /^tod[oa]s?$/i;
const NUMBER = /\d[\d.,]*/g;

export interface CustomerPaymentTexts {
  // Aviso a la dueña. Marcadores: {name} {paid} {conversion} {reference} {bank} {date} {balance}.
  readonly ownerNotice: string;
  // Marcadores: {recorded} {rate} {date}.
  readonly conversion: string;
  readonly unknownBank: string;
  // Aviso a la dueña si no se pudo anotar por una falla del sistema. Marcadores: {name} {amount} {reference} {reason}.
  readonly notRecordedNotice: string;
}

export interface CustomerPaymentDeps {
  readonly customers: CustomerRepository;
  readonly ledger: LedgerRepository;
  readonly payments: PaymentApplier;
  readonly sender: MessageSender;
  readonly owners: readonly PhoneNumber[];
  readonly debtTexts: DebtTextFormatter;
  readonly money: MoneyFormatter;
  readonly currencyNames: Readonly<Record<Currency, string>>;
  readonly texts: CustomerPaymentTexts;
  // Hoy en la zona del comercio (AAAA-MM-DD).
  readonly today: () => string;
  readonly maxAgeDays: number;
  // Frases con que el cliente dice que pagó todo («ese mismo monto», «lo que debía»): se anota su saldo completo.
  readonly paidInFullPhrases: RegExp;
}

/**
 * Registra el abono que avisa un cliente. Regla del comercio (22-nov-2026): lo que dice el cliente es verdad hasta
 * que se demuestre lo contrario. Se anota de una vez, queda «por confirmar» y se avisa a la dueña, que confirma
 * los que le llegaron y anula los que no. Dos variantes (`evidence`):
 * - RECEIPT: con la IMAGEN del comprobante; solo existe en mensajes con imagen y usa los datos impresos.
 * - CUSTOMER_WORD: con lo que dice el cliente. Exige la referencia (con ella la dueña lo busca en su banco y lo
 *   puede anular); sin monto, solo si dice que pagó todo lo que debe.
 * La referencia no puede repetirse.
 */
export class CustomerPaymentTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly evidence: PaymentEvidence,
    private readonly deps: CustomerPaymentDeps,
  ) {}

  isAvailableFor(message: IncomingMessage): boolean {
    return this.evidence === PaymentEvidence.CUSTOMER_WORD || message.image !== null;
  }

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    const phone = context.message.senderPhone;
    const customer = phone ? await this.deps.customers.findByPhone(phone) : null;
    if (!customer) {
      return { error: "The sender is not a registered customer: do not record anything; forward it to the owner." };
    }
    const paidOn = this.paidOn(textArg(args, "paid_on") || this.defaultDate());
    if (!paidOn) {
      return { error: `paid_on must be the payment date (YYYY-MM-DD), not in the future nor older than ${this.deps.maxAgeDays} days.` };
    }
    try {
      return await this.record(customer, args, paidOn, context);
    } catch (error) {
      if (error instanceof ExchangeRateUnavailable) {
        await this.notifyNotRecorded(customer, args);
      }
      return this.explain(error);
    }
  }

  private async record(
    customer: Customer,
    args: Readonly<Record<string, unknown>>,
    paidOn: string,
    context: ToolContext,
  ): Promise<ToolResult> {
    const paid = await this.paidAmount(customer, args, context.message);
    if (!(paid instanceof Money)) {
      return paid;
    }
    const reference = PaymentReference.from(textArg(args, "reference"));
    const applied = await this.deps.payments.apply({
      customer,
      paid,
      paidOn,
      reference,
      note: textArg(args, "bank") || null,
      operationId: context.nextOperationId(),
      evidence: this.evidence,
    });
    const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(customer.id));
    await this.notifyOwners(customer, applied, reference.value, textArg(args, "bank"), paidOn, statement);
    return this.describe(applied, statement);
  }

  private async paidAmount(
    customer: Customer,
    args: Readonly<Record<string, unknown>>,
    message: IncomingMessage,
  ): Promise<Money | ToolResult> {
    const amount = textArg(args, "amount");
    if (WHOLE_BALANCE.test(amount) && this.evidence === PaymentEvidence.CUSTOMER_WORD) {
      return this.wholeBalance(customer);
    }
    if (!amount) {
      return { error: "Ask the customer how much they paid (amount and currency), or whether it was everything they owe." };
    }
    const currency = textArg(args, "currency").toUpperCase() as Currency;
    if (!(currency in this.deps.currencyNames)) {
      return { error: "currency must be USD, VES or EUR" };
    }
    const paid = Money.parsePositive(amount, currency);
    const texts = [message.text.value, message.quotedText ?? ""];
    if (this.evidence === PaymentEvidence.RECEIPT || texts.some((text) => writtenIn(text, paid))) {
      return paid;
    }
    // «Por ese mismo monto», «lo que debía»: el cliente se refiere a su saldo, que no escribió. Se anota completo.
    if (texts.some((text) => this.deps.paidInFullPhrases.test(text))) {
      return this.wholeBalance(customer);
    }
    return { error: "The customer did not write that amount (nor quote a message with it). Never take it from the balance: ask how much they paid, or whether it was everything they owe." };
  }

  // «Pagué todo» vale si debe en una sola moneda: el monto es su deuda.
  private async wholeBalance(customer: Customer): Promise<Money | ToolResult> {
    const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(customer.id));
    const owed = statement.nonZeroBalances.filter((money) => money.minorUnits > 0);
    if (owed.length !== 1) {
      return { error: "The customer owes nothing or owes in several currencies: ask how much they paid and in which currency." };
    }
    return owed[0];
  }

  // Con comprobante la fecha es obligatoria (viene impresa); si solo lo dice el cliente, por defecto es hoy.
  private defaultDate(): string {
    return this.evidence === PaymentEvidence.CUSTOMER_WORD ? this.deps.today() : "";
  }

  // Una falla del sistema (no del cliente): la dueña se entera por aquí, sin depender de que el modelo la avise.
  private async notifyNotRecorded(customer: Customer, args: Readonly<Record<string, unknown>>): Promise<void> {
    const text = MessageText.from(renderTemplate(this.deps.texts.notRecordedNotice, {
      name: customer.nickname.value,
      amount: [textArg(args, "amount"), textArg(args, "currency")].filter(Boolean).join(" ") || "?",
      reference: textArg(args, "reference") || "?",
      reason: "no tengo la tasa BCV del día del pago",
    }));
    for (const owner of this.deps.owners) {
      await this.deps.sender.send(new OutgoingMessage(ChatId.from(owner.toWhatsAppJid()), text));
    }
  }

  private explain(error: unknown): ToolResult {
    if (error instanceof DuplicatePaymentReference) {
      return { error: "This receipt (same reference) was already recorded. Do not record it again; tell the customer." };
    }
    if (error instanceof ExchangeRateUnavailable) {
      return { error: "The BCV rate is not available now, so it could not be recorded. The owner was already told: tell the customer she will check it." };
    }
    if (error instanceof DomainError) {
      return this.evidence === PaymentEvidence.RECEIPT
        ? { error: "Amount or reference not readable in the receipt: ask for a clearer screenshot." }
        : { error: "Invalid amount or reference: ask the customer for the payment reference (at least 4 digits) and the amount." };
    }
    throw error;
  }

  private paidOn(text: string): string | null {
    if (!ISO_DATE.test(text)) {
      return null;
    }
    const age = (Date.parse(this.deps.today()) - Date.parse(text)) / MS_PER_DAY;
    return age >= 0 && age <= this.deps.maxAgeDays ? text : null;
  }

  private async notifyOwners(
    customer: Customer,
    applied: AppliedPayment,
    reference: string,
    bank: string,
    paidOn: string,
    statement: DebtStatement,
  ): Promise<void> {
    if (!applied.isNew) {
      return;
    }
    const text = MessageText.from(renderTemplate(this.deps.texts.ownerNotice, {
      name: customer.nickname.value,
      paid: this.deps.money.formatAbsolute(applied.paid),
      conversion: this.conversionText(applied),
      reference,
      bank: bank || this.deps.texts.unknownBank,
      date: formatIsoDate(paidOn),
      balance: this.deps.debtTexts.ownerBalance(customer, statement),
    }));
    for (const owner of this.deps.owners) {
      await this.deps.sender.send(new OutgoingMessage(ChatId.from(owner.toWhatsAppJid()), text));
    }
  }

  private conversionText(applied: AppliedPayment): string {
    if (!applied.conversion) {
      return "";
    }
    return renderTemplate(this.deps.texts.conversion, {
      recorded: this.deps.money.formatAbsolute(applied.recorded),
      rate: this.deps.money.formatBolivarRates(applied.conversion.rates),
      date: formatIsoDate(applied.conversion.valueDate),
    });
  }

  // Para el cliente, con la moneda escrita ("dólares"): con solo "$" el modelo llegó a decir "pesos".
  private describe(applied: AppliedPayment, statement: DebtStatement): ToolResult {
    const names = this.deps.currencyNames;
    const spoken = (money: Money) => `${this.deps.money.formatNumber(money)} ${names[money.currency]}`;
    return {
      recorded: true,
      owner_will_verify: true,
      paid: spoken(applied.paid),
      credited_to_debt: spoken(applied.recorded),
      bcv_rate: applied.conversion ? this.deps.money.formatBolivarRates(applied.conversion.rates) : null,
      rate_value_date: applied.conversion?.valueDate ?? null,
      new_balance: statement.isSettled ? "al día" : statement.nonZeroBalances.map((money) =>
        `${spoken(money)}${money.minorUnits < 0 ? " a su favor" : ""}`).join(" · "),
    };
  }
}

// Con solo la palabra del cliente, el monto tiene que estar escrito en su mensaje (el modelo llegó a sacarlo del saldo).
// También vale si respondió citando un mensaje con el monto («el de acá»).
function writtenIn(text: string, paid: Money): boolean {
  return (text.match(NUMBER) ?? []).some((number) => {
    try {
      return Money.parsePositive(number, paid.currency).minorUnits === paid.minorUnits;
    } catch {
      return false;
    }
  });
}
