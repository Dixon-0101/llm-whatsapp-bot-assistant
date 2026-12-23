import { DebtStatement } from "../../domain/debt_statement.js";
import type { AppliedPayment } from "../debt/applied_payment.js";
import type { DebtTextFormatter } from "../debt/debt_text_formatter.js";
import type { MoneyFormatter } from "../debt/money_formatter.js";
import type { PaymentApplier } from "../debt/payment_applier.js";
import type { PaymentRequest } from "../debt/payment_request.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import { formatIsoDate } from "../text/format_iso_date.js";
import { renderTemplate } from "../text/render_template.js";
import type { AmountParser } from "./amount_parser.js";
import type { CommandInput } from "./command_input.js";
import type { CustomerFinder } from "./customer_finder.js";
import type { OwnerCommand } from "./owner_command.js";

const NOTE_SEPARATOR = " ";

export interface RecordPaymentTexts {
  readonly usage: string;
  readonly recorded: string;
  // Marcadores: {paid} {rate} {date} {recorded} {balance}.
  readonly recordedConverted: string;
  readonly alreadyRecorded: string;
}

export interface RecordPaymentDeps {
  readonly finder: CustomerFinder;
  readonly amounts: AmountParser;
  readonly payments: PaymentApplier;
  readonly ledger: LedgerRepository;
  readonly debtTexts: DebtTextFormatter;
  readonly money: MoneyFormatter;
}

/**
 * "abono Maria 400 bs": registra un abono con la regla de monedas del comercio (un pago en bolívares a una
 * deuda en dólares se convierte con la tasa BCV del día) y le dice a la dueña cómo quedó.
 */
export class RecordPaymentCommand implements OwnerCommand {
  readonly usage: string;

  constructor(
    private readonly texts: RecordPaymentTexts,
    private readonly deps: RecordPaymentDeps,
  ) {
    this.usage = texts.usage;
  }

  async execute({ args, operationId }: CommandInput): Promise<string> {
    const [nicknameText, ...amountArgs] = args;
    const customer = await this.deps.finder.byNickname(nicknameText);
    const { money, rest } = this.deps.amounts.parse(amountArgs);
    return this.record({
      customer,
      paid: money,
      paidOn: null,
      reference: null,
      note: rest.length > 0 ? rest.join(NOTE_SEPARATOR) : null,
      operationId,
    });
  }

  /** Registra el abono y arma la respuesta para la dueña (también lo usa la herramienta del modelo). */
  async record(request: PaymentRequest): Promise<string> {
    const applied = await this.deps.payments.apply(request);
    if (!applied.isNew) {
      return this.texts.alreadyRecorded;
    }
    const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(request.customer.id));
    return this.reply(applied, this.deps.debtTexts.ownerBalance(request.customer, statement));
  }

  private reply(applied: AppliedPayment, balance: string): string {
    if (!applied.conversion) {
      return renderTemplate(this.texts.recorded, { balance });
    }
    return renderTemplate(this.texts.recordedConverted, {
      paid: this.deps.money.formatAbsolute(applied.paid),
      rate: this.deps.money.formatBolivarRates(applied.conversion.rates),
      date: formatIsoDate(applied.conversion.valueDate),
      recorded: this.deps.money.formatAbsolute(applied.recorded),
      balance,
    });
  }
}
