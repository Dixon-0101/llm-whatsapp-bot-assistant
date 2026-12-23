import { randomUUID } from "node:crypto";
import type { Customer } from "../../../domain/customer.js";
import { DebtStatement } from "../../../domain/debt_statement.js";
import { LedgerEntry } from "../../../domain/ledger_entry.js";
import { LedgerEntryKind } from "../../../domain/ledger_entry_kind.js";
import { CommandRejected } from "../../commands/command_rejected.js";
import type { CustomerFinder } from "../../commands/customer_finder.js";
import type { DebtTextFormatter } from "../../debt/debt_text_formatter.js";
import type { MoneyFormatter } from "../../debt/money_formatter.js";
import type { EventBus } from "../../events/event_bus.js";
import { EventName } from "../../events/event_name.js";
import type { ItemizedSaleStore } from "../../ports/itemized_sale_store.js";
import type { LedgerRepository } from "../../ports/ledger_repository.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolContext } from "../tool_context.js";
import type { ToolDefinition } from "../tool_definition.js";
import { textArg } from "./command_tool.js";

const LIST_LIMIT = 5;
const LAST = "last";

export interface CancelSaleDeps {
  readonly finder: CustomerFinder;
  readonly ledger: LedgerRepository;
  readonly store: ItemizedSaleStore;
  readonly events: EventBus;
  readonly debtTexts: DebtTextFormatter;
  readonly money: MoneyFormatter;
  readonly now: () => Date;
  readonly newId?: () => string;
}

/**
 * La dueña anula una venta («anula la venta de Marta»): la deuda baja en ese monto y, si era por productos, el
 * stock vuelve. No se borra nada: queda un movimiento enlazado a la venta. Si el cliente tiene varias ventas, se
 * pide cuál (o la última).
 */
export class CancelSaleTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly deps: CancelSaleDeps,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    try {
      const customer = await this.deps.finder.byNickname(textArg(args, "nickname"));
      const sales = await this.activeSales(customer);
      const wanted = textArg(args, "sale_id");
      const sale = wanted === LAST ? sales[0] : wanted ? sales.find((candidate) => candidate.id === wanted) : sales.length === 1 ? sales[0] : undefined;
      if (!sale) {
        return sales.length === 0
          ? { error: `${customer.nickname.value} has no sale to cancel.` }
          : {
            error: "Which sale? Ask the owner, or pass sale_id (\"last\" for the most recent).",
            sales: sales.slice(0, LIST_LIMIT).map((candidate) => ({
              sale_id: candidate.id,
              date: candidate.createdAt.toISOString().slice(0, 10),
              description: candidate.description,
              amount: this.deps.money.formatAbsolute(candidate.amount),
            })),
          };
      }
      return await this.cancel(customer, sale, context.nextOperationId());
    } catch (error) {
      if (error instanceof CommandRejected) {
        return { result: error.reply };
      }
      throw error;
    }
  }

  private async cancel(customer: Customer, sale: LedgerEntry, operationId: string): Promise<ToolResult> {
    const result = await this.deps.store.cancel(sale, new LedgerEntry({
      id: (this.deps.newId ?? randomUUID)(),
      customerId: customer.id,
      kind: LedgerEntryKind.SALE_CANCELLATION,
      amount: sale.amount,
      note: null,
      createdAt: this.deps.now(),
      sourceMessageId: operationId,
      cancelsEntryId: sale.id,
    }));
    if (!result.cancelled) {
      return { result: "That sale was already cancelled." };
    }
    await this.deps.events.publish(EventName.DEBT_CHANGED, { customerId: customer.id });
    const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(customer.id));
    return {
      cancelled: sale.description ?? "venta",
      amount: this.deps.money.formatAbsolute(sale.amount),
      stock_returned: result.restocked.map((item) => `${item.quantity} × ${item.productName}`),
      balance: this.deps.debtTexts.ownerBalance(customer, statement),
    };
  }

  // Ventas no anuladas, la más reciente primero.
  private async activeSales(customer: Customer): Promise<LedgerEntry[]> {
    const entries = await this.deps.ledger.entriesFor(customer.id);
    const cancelled = new Set(entries.map((entry) => entry.cancelsEntryId).filter(Boolean));
    // Las entradas vienen en orden de registro: al revés y con orden estable, a igual hora gana la registrada después.
    return [...entries].reverse()
      .filter((entry) => entry.kind === LedgerEntryKind.SALE && !cancelled.has(entry.id))
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  }
}
