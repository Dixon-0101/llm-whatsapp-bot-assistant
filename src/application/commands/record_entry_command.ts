import { randomUUID } from "node:crypto";
import { DebtStatement } from "../../domain/debt_statement.js";
import { LedgerEntry } from "../../domain/ledger_entry.js";
import { LedgerEntryKind } from "../../domain/ledger_entry_kind.js";
import type { DebtTextFormatter } from "../debt/debt_text_formatter.js";
import type { EventBus } from "../events/event_bus.js";
import { EventName } from "../events/event_name.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import { renderTemplate } from "../text/render_template.js";
import type { AmountParser } from "./amount_parser.js";
import type { CommandInput } from "./command_input.js";
import type { CustomerFinder } from "./customer_finder.js";
import type { OwnerCommand } from "./owner_command.js";

const DESCRIPTION_SEPARATOR = " ";

export interface RecordEntryDeps {
  readonly finder: CustomerFinder;
  readonly amounts: AmountParser;
  readonly ledger: LedgerRepository;
  readonly debtTexts: DebtTextFormatter;
  readonly events: EventBus;
  readonly now: () => Date;
  readonly newId?: () => string;
}

export interface RecordEntryTexts {
  readonly usage: string;
  readonly recorded: string;
  readonly alreadyRecorded: string;
}

/**
 * "venta Maria 15 usd productos" / "abono Maria 10": registra una venta o un abono y publica
 * `debt.changed` para que se actualice el mensaje fijado del cliente.
 */
export class RecordEntryCommand implements OwnerCommand {
  readonly usage: string;

  constructor(
    private readonly kind: LedgerEntryKind,
    private readonly texts: RecordEntryTexts,
    private readonly deps: RecordEntryDeps,
  ) {
    this.usage = texts.usage;
  }

  async execute({ args, operationId }: CommandInput): Promise<string> {
    const [nicknameText, ...amountArgs] = args;
    const customer = await this.deps.finder.byNickname(nicknameText);
    const { money, rest } = this.deps.amounts.parse(amountArgs);
    const isNew = await this.deps.ledger.record(new LedgerEntry({
      id: (this.deps.newId ?? randomUUID)(),
      customerId: customer.id,
      kind: this.kind,
      amount: money,
      note: rest.length > 0 ? rest.join(DESCRIPTION_SEPARATOR) : null,
      createdAt: this.deps.now(),
      sourceMessageId: operationId,
    }));
    if (!isNew) {
      return this.texts.alreadyRecorded;
    }
    await this.deps.events.publish(EventName.DEBT_CHANGED, { customerId: customer.id });
    const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(customer.id));
    return renderTemplate(this.texts.recorded, {
      name: customer.nickname.value,
      balance: this.deps.debtTexts.ownerBalance(customer, statement),
    });
  }
}

