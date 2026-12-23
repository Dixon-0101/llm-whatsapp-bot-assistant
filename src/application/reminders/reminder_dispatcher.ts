import { Currency } from "../../domain/currency.js";
import { DebtStatement } from "../../domain/debt_statement.js";
import { MessageText } from "../../domain/message_text.js";
import type { Money } from "../../domain/money.js";
import { OutgoingMessage } from "../../domain/outgoing_message.js";
import { type Reminder, ReminderRequester } from "../../domain/reminder.js";
import type { MoneyFormatter } from "../debt/money_formatter.js";
import { describeError } from "../errors/describe_error.js";
import { MessageNotSent } from "../errors/message_not_sent.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import type { ReminderRepository } from "../ports/reminder_repository.js";
import type { Logger } from "../ports/logger.js";
import type { MessageSender } from "../ports/message_sender.js";
import type { CurrencyConverter } from "../rates/currency_converter.js";
import { renderTemplate } from "../text/render_template.js";
import { type LocalClock, minutesOf } from "./local_clock.js";
import type { ReminderPolicy } from "./reminder_policy.js";
import type { ReminderTexts } from "./reminder_texts.js";

const NOON = 12;
const EVENING = 19;
const BATCH = 20;

export interface ReminderDispatcherDeps {
  readonly reminders: ReminderRepository;
  readonly customers: CustomerRepository;
  readonly ledger: LedgerRepository;
  readonly converter: CurrencyConverter;
  readonly sender: MessageSender;
  readonly money: MoneyFormatter;
  readonly clock: LocalClock;
  readonly policy: ReminderPolicy;
  readonly texts: ReminderTexts;
  readonly ownerName: string;
  readonly now: () => Date;
  readonly logger: Logger;
}


/**
 * Envía los avisos cuya hora llegó. Fuera del horario permitido no escribe (los atrasados, p. ej. por un reinicio,
 * salen al abrir el horario). Si es sobre la deuda, muestra el saldo de ese momento (con bolívares a la tasa del
 * día) y, si ya pagó, no lo envía. Si WhatsApp no está conectado, lo deja para la próxima revisión.
 */
export class ReminderDispatcher {
  constructor(private readonly deps: ReminderDispatcherDeps) {}

  async sendDue(): Promise<number> {
    const now = this.deps.now();
    const minute = this.deps.clock.minuteOfDay(now);
    if (minute < minutesOf(this.deps.policy.earliest) || minute > minutesOf(this.deps.policy.latest)) {
      return 0;
    }
    let sent = 0;
    for (const reminder of await this.deps.reminders.due(now, BATCH)) {
      try {
        sent += (await this.deliver(reminder, now)) ? 1 : 0;
      } catch (error) {
        this.deps.logger.error("Reminder not sent", { reminderId: reminder.id, error: describeError(error) });
        if (error instanceof MessageNotSent) {
          break;
        }
      }
    }
    return sent;
  }

  private async deliver(reminder: Reminder, now: Date): Promise<boolean> {
    const customer = reminder.customerId ? await this.deps.customers.findById(reminder.customerId) : null;
    const statement = customer ? DebtStatement.fromEntries(await this.deps.ledger.entriesFor(customer.id)) : null;
    if (reminder.aboutDebt && statement?.isSettled) {
      await this.deps.reminders.cancel(reminder.id, now);
      this.deps.logger.info("Reminder cancelled: debt already settled", { reminderId: reminder.id });
      return false;
    }
    const parts = [
      `${this.greeting(now, customer?.nickname.value ?? null)} ${this.body(reminder, customer !== null)}`,
      reminder.aboutDebt && statement ? await this.debt(statement) : null,
    ].filter((part): part is string => Boolean(part));
    await this.deps.sender.send(new OutgoingMessage(reminder.chatId, MessageText.from(parts.join("\n\n"))));
    await this.deps.reminders.markSent(reminder.id, now);
    return true;
  }

  private greeting(now: Date, name: string | null): string {
    const hour = this.deps.clock.partsOf(now).hour;
    const template = hour < NOON ? this.deps.texts.morning : hour < EVENING ? this.deps.texts.afternoon : this.deps.texts.evening;
    return renderTemplate(template, { name: name ? `, ${name}` : "" });
  }

  private body(reminder: Reminder, toCustomer: boolean): string {
    const texts = this.deps.texts;
    const template = reminder.requestedBy === ReminderRequester.CUSTOMER
      ? texts.askedByCustomer
      : toCustomer ? texts.fromOwner : texts.toOwner;
    return renderTemplate(template, { topic: reminder.topic, owner: this.deps.ownerName });
  }

  private async debt(statement: DebtStatement): Promise<string | null> {
    const owed = statement.nonZeroBalances.filter((money) => money.minorUnits > 0);
    if (owed.length === 0) {
      return null;
    }
    const lines = await Promise.all(owed.map((money) => this.debtLine(money)));
    return renderTemplate(this.deps.texts.debt, { balances: lines.join("\n") });
  }

  private async debtLine(money: Money): Promise<string> {
    const amount = this.deps.money.formatAbsolute(money);
    if (money.currency === Currency.VES) {
      return renderTemplate(this.deps.texts.debtLineWithoutRate, { amount });
    }
    try {
      const conversion = await this.deps.converter.convert(money, Currency.VES);
      return renderTemplate(this.deps.texts.debtLine, { amount, bolivares: this.deps.money.formatAbsolute(conversion.converted) });
    } catch (error) {
      this.deps.logger.warn("No BCV rate for the reminder", { error: describeError(error) });
      return renderTemplate(this.deps.texts.debtLineWithoutRate, { amount });
    }
  }
}
