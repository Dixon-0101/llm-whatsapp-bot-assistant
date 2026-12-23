import { AmountParser } from "../../src/application/commands/amount_parser.js";
import { CommandName } from "../../src/application/commands/command_name.js";
import { CommandParser } from "../../src/application/commands/command_parser.js";
import { CommandRunner } from "../../src/application/commands/command_runner.js";
import { CustomerFinder } from "../../src/application/commands/customer_finder.js";
import { HelpCommand } from "../../src/application/commands/help_command.js";
import { ListDebtsCommand } from "../../src/application/commands/list_debts_command.js";
import type { OwnerCommand } from "../../src/application/commands/owner_command.js";
import { OwnerCommandService } from "../../src/application/commands/owner_command_service.js";
import { RecordEntryCommand } from "../../src/application/commands/record_entry_command.js";
import { RecordPaymentCommand } from "../../src/application/commands/record_payment_command.js";
import { ReversePaymentCommand } from "../../src/application/commands/reverse_payment_command.js";
import { RestorePaymentCommand } from "../../src/application/commands/restore_payment_command.js";
import { MoneyFormatter } from "../../src/application/debt/money_formatter.js";
import { PaymentApplier } from "../../src/application/debt/payment_applier.js";
import { CurrencyConverter } from "../../src/application/rates/currency_converter.js";
import { CURRENCY_SYMBOLS, DISPLAY_LOCALE } from "../../src/config/currencies.js";
import { FixedExchangeRates } from "../fakes/fixed_exchange_rates.js";
import { RegisterCustomerCommand } from "../../src/application/commands/register_customer_command.js";
import { ShowDebtCommand } from "../../src/application/commands/show_debt_command.js";
import { EventName } from "../../src/application/events/event_name.js";
import { COMMAND_KEYWORDS } from "../../src/config/command_keywords.js";
import { CURRENCY_ALIASES } from "../../src/config/currencies.js";
import { CONFIRM_PAYMENTS_TEXTS, OWNER_TEXTS, PENDING_PAYMENTS_TEXTS } from "../../src/config/owner_texts.js";
import { ConfirmPaymentsCommand } from "../../src/application/commands/confirm_payments_command.js";
import { PendingPaymentsCommand } from "../../src/application/commands/pending_payments_command.js";
import { Currency } from "../../src/domain/currency.js";
import { LedgerEntryKind } from "../../src/domain/ledger_entry_kind.js";
import { InMemoryEventBus } from "../../src/infrastructure/events/in_memory_event_bus.js";
import { FakeWhatsAppDirectory } from "../fakes/fake_whatsapp_directory.js";
import { InMemoryCustomerRepository } from "../fakes/in_memory_customer_repository.js";
import { InMemoryLedgerRepository } from "../fakes/in_memory_ledger_repository.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { makeDebtTexts, TEST_NOW } from "./debt_fixtures_clock.js";
import { makeIncomingMessage } from "./make_incoming_message.js";

export const OWNER_PHONE = "584140000001";
export const NO_WHATSAPP_PHONE = "584169999999";

/** Arma el servicio de comandos de la dueña con repositorios en memoria, como en bootstrap. */
export function buildOwnerHarness(rates = new FixedExchangeRates()) {
  const customers = new InMemoryCustomerRepository();
  const ledger = new InMemoryLedgerRepository();
  const events = new InMemoryEventBus(new SilentLogger());
  const debtChanges: string[] = [];
  events.subscribe(EventName.DEBT_CHANGED, async ({ customerId }) => void debtChanges.push(customerId));
  const debtTexts = makeDebtTexts();
  const finder = new CustomerFinder(customers, OWNER_TEXTS.unknownCustomer);
  let ids = 0;
  const newId = () => `id-${++ids}`;
  const entryDeps = {
    finder,
    amounts: new AmountParser(CURRENCY_ALIASES, Currency.USD),
    ledger,
    debtTexts,
    events,
    now: () => TEST_NOW,
    newId,
  };
  const money = new MoneyFormatter(CURRENCY_SYMBOLS, DISPLAY_LOCALE);
  const payments = new PaymentApplier({ ledger, converter: new CurrencyConverter(rates), events, now: () => TEST_NOW, newId });
  const help = new HelpCommand(OWNER_TEXTS.help);
  const commands = new Map<CommandName, OwnerCommand>([
    [CommandName.REGISTER_CUSTOMER, new RegisterCustomerCommand({
      customers,
      directory: new FakeWhatsAppDirectory([NO_WHATSAPP_PHONE]),
      texts: OWNER_TEXTS,
      defaultCountryCode: "58",
      newId,
    })],
    [CommandName.RECORD_SALE, new RecordEntryCommand(LedgerEntryKind.SALE, {
      usage: OWNER_TEXTS.usageRecordSale,
      recorded: OWNER_TEXTS.saleRecorded,
      alreadyRecorded: OWNER_TEXTS.entryAlreadyRecorded,
    }, entryDeps)],
    [CommandName.RECORD_PAYMENT, new RecordPaymentCommand({
      usage: OWNER_TEXTS.usageRecordPayment,
      recorded: OWNER_TEXTS.paymentRecorded,
      recordedConverted: OWNER_TEXTS.paymentRecordedConverted,
      alreadyRecorded: OWNER_TEXTS.entryAlreadyRecorded,
    }, { finder, amounts: entryDeps.amounts, payments, ledger, debtTexts, money })],
    [CommandName.REVERSE_PAYMENT, new ReversePaymentCommand({
      usage: OWNER_TEXTS.usageReversePayment,
      notFound: OWNER_TEXTS.paymentNotFound,
      alreadyReversed: OWNER_TEXTS.paymentAlreadyReversed,
      reversedAndRestored: OWNER_TEXTS.paymentReversedAndRestored,
      reversed: OWNER_TEXTS.paymentReversed,
    }, { customers, ledger, debtTexts, money, events, now: () => TEST_NOW, newId })],
    [CommandName.RESTORE_PAYMENT, new RestorePaymentCommand({
      usage: OWNER_TEXTS.usageRestorePayment,
      notFound: OWNER_TEXTS.paymentNotFound,
      notReversed: OWNER_TEXTS.paymentNotReversed,
      alreadyRestored: OWNER_TEXTS.paymentAlreadyRestored,
      restored: OWNER_TEXTS.paymentRestored,
    }, { customers, ledger, debtTexts, money, events, now: () => TEST_NOW, newId })],
    [CommandName.CONFIRM_PAYMENTS, new ConfirmPaymentsCommand(CONFIRM_PAYMENTS_TEXTS,
      { ledger, customers, money, now: () => TEST_NOW })],
    [CommandName.PENDING_PAYMENTS, new PendingPaymentsCommand(PENDING_PAYMENTS_TEXTS, ledger, customers, money)],
    [CommandName.SHOW_DEBT, new ShowDebtCommand(OWNER_TEXTS.usageShowDebt, finder, ledger, debtTexts)],
    [CommandName.LIST_DEBTS, new ListDebtsCommand(customers, ledger, debtTexts, OWNER_TEXTS)],
    [CommandName.HELP, help],
  ]);
  const runner = new CommandRunner(OWNER_TEXTS.invalidInput);
  const service = new OwnerCommandService(new CommandParser(COMMAND_KEYWORDS), commands, help, runner);
  let messages = 0;
  const say = async (text: string, messageId = `OWNER-${++messages}`) =>
    (await service.buildReply(makeIncomingMessage(text, messageId, OWNER_PHONE))).text.value;
  return { say, customers, ledger, debtChanges, commands, runner, payments, money, events, rates };
}
