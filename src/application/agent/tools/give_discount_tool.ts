import { randomUUID } from "node:crypto";
import type { Currency } from "../../../domain/currency.js";
import { DebtStatement } from "../../../domain/debt_statement.js";
import { DomainError } from "../../../domain/domain_error.js";
import { LedgerEntry } from "../../../domain/ledger_entry.js";
import { LedgerEntryKind } from "../../../domain/ledger_entry_kind.js";
import { Money } from "../../../domain/money.js";
import { CommandRejected } from "../../commands/command_rejected.js";
import type { CustomerFinder } from "../../commands/customer_finder.js";
import type { DebtTextFormatter } from "../../debt/debt_text_formatter.js";
import type { MoneyFormatter } from "../../debt/money_formatter.js";
import type { EventBus } from "../../events/event_bus.js";
import { EventName } from "../../events/event_name.js";
import type { LedgerRepository } from "../../ports/ledger_repository.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolContext } from "../tool_context.js";
import type { ToolDefinition } from "../tool_definition.js";
import { textArg } from "./command_tool.js";

export interface GiveDiscountDeps {
  readonly finder: CustomerFinder;
  readonly ledger: LedgerRepository;
  readonly events: EventBus;
  readonly debtTexts: DebtTextFormatter;
  readonly money: MoneyFormatter;
  readonly currencies: ReadonlySet<string>;
  readonly now: () => Date;
  readonly newId?: () => string;
}

/**
 * La dueña le hace un descuento a un cliente («descuéntale 12,50 € a Marta»): baja su deuda en ese monto, con el
 * motivo. Sin moneda, la que debe (si debe en una sola). No puede pasar de lo que debe: un descuento no deja saldo
 * a favor.
 */
export class GiveDiscountTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly deps: GiveDiscountDeps,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    try {
      const customer = await this.deps.finder.byNickname(textArg(args, "nickname"));
      const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(customer.id));
      const owed = statement.nonZeroBalances.filter((money) => money.minorUnits > 0);
      const currency = (textArg(args, "currency").toUpperCase() || (owed.length === 1 ? owed[0].currency : "")) as Currency;
      if (!this.deps.currencies.has(currency)) {
        return { error: "Say the currency of the discount (the customer owes in several currencies or none)." };
      }
      const discount = Money.parsePositive(textArg(args, "amount"), currency);
      const debt = owed.find((money) => money.currency === currency);
      if (!debt || discount.minorUnits > debt.minorUnits) {
        return { error: `The discount is more than what ${customer.nickname.value} owes in that currency (${debt ? this.deps.money.formatAbsolute(debt) : "nothing"}). Nothing was recorded.` };
      }
      const reason = textArg(args, "reason");
      await this.deps.ledger.record(new LedgerEntry({
        id: (this.deps.newId ?? randomUUID)(),
        customerId: customer.id,
        kind: LedgerEntryKind.DISCOUNT,
        amount: discount,
        note: reason || null,
        createdAt: this.deps.now(),
        sourceMessageId: context.nextOperationId(),
      }));
      await this.deps.events.publish(EventName.DEBT_CHANGED, { customerId: customer.id });
      const after = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(customer.id));
      return { discounted: this.deps.money.formatAbsolute(discount), balance: this.deps.debtTexts.ownerBalance(customer, after) };
    } catch (error) {
      if (error instanceof CommandRejected) {
        return { result: error.reply };
      }
      if (error instanceof DomainError) {
        return { error: "Invalid amount: say it as money, e.g. \"12,50\"." };
      }
      throw error;
    }
  }
}
