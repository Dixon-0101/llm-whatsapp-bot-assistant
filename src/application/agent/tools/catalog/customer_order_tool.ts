import { ChatId } from "../../../../domain/chat_id.js";
import { DomainError } from "../../../../domain/domain_error.js";
import { InsufficientStock } from "../../../../domain/insufficient_stock.js";
import { MessageText } from "../../../../domain/message_text.js";
import { OutgoingMessage } from "../../../../domain/outgoing_message.js";
import type { PhoneNumber } from "../../../../domain/phone_number.js";
import { ProductName } from "../../../../domain/product_name.js";
import type { ItemizedSaleResult, ItemizedSaleService, SaleItemRequest } from "../../../catalog/itemized_sale_service.js";
import { CommandRejected } from "../../../commands/command_rejected.js";
import type { DebtTextFormatter } from "../../../debt/debt_text_formatter.js";
import { ProductNotFound } from "../../../errors/product_not_found.js";
import type { CustomerRepository } from "../../../ports/customer_repository.js";
import type { MessageSender } from "../../../ports/message_sender.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import { renderTemplate } from "../../../text/render_template.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolContext } from "../../tool_context.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";
import { type CatalogFormatting, spoken } from "./catalog_tool_support.js";
import { parseItems } from "./product_sale_tool.js";

export interface CustomerOrderTexts {
  // Aviso a la dueña. Marcadores: {name} {items} {total} {note} {balance} {low_stock}.
  readonly ownerNotice: string;
  // Marcador {note}.
  readonly noteLine: string;
  // Marcador {items}.
  readonly lowStockLine: string;
  // Pidieron más de lo que hay (no se anotó nada). Marcadores: {name} {requested} {product} {available}.
  readonly shortageNotice: string;
}

export interface CustomerOrderDeps {
  readonly sales: ItemizedSaleService;
  readonly products: ProductRepository;
  readonly customers: CustomerRepository;
  readonly sender: MessageSender;
  readonly owners: readonly PhoneNumber[];
  readonly debtTexts: DebtTextFormatter;
  readonly formatting: CatalogFormatting;
  readonly texts: CustomerOrderTexts;
  readonly now: () => Date;
}

// Un aviso de faltante por cliente y producto cada tanto: si insiste o repite el pedido, no se llena el chat de Ana.
const SHORTAGE_NOTICE_COOLDOWN_MS = 60 * 60 * 1000;

/**
 * El cliente compra productos del catálogo que HAY en stock: se le anotan de una vez a su cuenta (precio y total
 * los calcula el código, y el stock se descuenta), sin esperar a la dueña, a la que solo se le avisa
 * (decisión del 22-nov-2026). Lo que no tiene control de stock (por encargo) no se anota: lo decide la dueña.
 * Si piden más de lo que hay, no se anota nada, se le avisa a la dueña (sabe que hay demanda) y el modelo le
 * ofrece al cliente lo que queda.
 */
export class CustomerOrderTool implements AgentTool {
  readonly changesData = true;
  private readonly lastShortageNotice = new Map<string, number>();

  constructor(
    readonly definition: ToolDefinition,
    private readonly deps: CustomerOrderDeps,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    const phone = context.message.senderPhone;
    const customer = phone ? await this.deps.customers.findByPhone(phone) : null;
    if (!customer) {
      return { error: "The sender is not a registered customer: do not record anything; forward the order to the owner." };
    }
    let items: SaleItemRequest[] = [];
    try {
      items = parseItems(args.items);
      const madeToOrder = await this.madeToOrder(items);
      if (madeToOrder.length > 0) {
        return { error: `Made to order (no stock kept): ${madeToOrder.join(", ")}. Nothing was recorded: forward the order to the owner.` };
      }
      const note = textArg(args, "note") || null;
      const result = await this.deps.sales.record({ customer, items, note, operationId: context.nextOperationId() });
      if (!result.isNew) {
        return { result: "This order was already recorded." };
      }
      await this.notifyOwners(customer.nickname.value, result, note);
      return {
        recorded: true,
        items: result.lines.map((line) =>
          `${line.quantity} × ${line.product.name.value} (${spoken(line.unitPrice, this.deps.formatting)} c/u${line.wholesale ? ", al mayor" : ""})`),
        total: this.total(result),
        new_balance: this.deps.debtTexts.ownerBalances(result.statement),
      };
    } catch (error) {
      if (error instanceof InsufficientStock) {
        await this.notifyShortage(customer.id, customer.nickname.value, items, error);
      }
      return this.explain(error);
    }
  }

  private async notifyShortage(
    customerId: string,
    name: string,
    items: readonly SaleItemRequest[],
    shortage: InsufficientStock,
  ): Promise<void> {
    const product = ProductName.from(shortage.productName);
    const key = `${customerId}/${product.key}`;
    const now = this.deps.now().getTime();
    if (now - (this.lastShortageNotice.get(key) ?? -Infinity) < SHORTAGE_NOTICE_COOLDOWN_MS) {
      return;
    }
    this.lastShortageNotice.set(key, now);
    const requested = items
      .filter((item) => ProductName.from(item.productName).key === product.key)
      .reduce((total, item) => total + item.quantity, 0);
    const text = MessageText.from(renderTemplate(this.deps.texts.shortageNotice, {
      name, requested: String(requested), product: shortage.productName, available: String(shortage.available),
    }));
    for (const owner of this.deps.owners) {
      await this.deps.sender.send(new OutgoingMessage(ChatId.from(owner.toWhatsAppJid()), text));
    }
  }

  private async madeToOrder(items: readonly SaleItemRequest[]): Promise<string[]> {
    const names: string[] = [];
    for (const item of items) {
      const product = await this.deps.products.findByName(ProductName.from(item.productName));
      if (product?.active && product.stock === null) {
        names.push(product.name.value);
      }
    }
    return names;
  }

  private total(result: ItemizedSaleResult): string {
    return result.totals.map((money) => spoken(money, this.deps.formatting)).join(" + ");
  }

  private async notifyOwners(name: string, result: ItemizedSaleResult, note: string | null): Promise<void> {
    const texts = this.deps.texts;
    const text = MessageText.from(renderTemplate(texts.ownerNotice, {
      name,
      items: result.lines.map((line) => `${line.quantity} × ${line.product.name.value}${line.wholesale ? " (al mayor)" : ""}`).join(", "),
      total: result.totals.map((money) => this.deps.formatting.money.formatAbsolute(money)).join(" + "),
      note: note ? renderTemplate(texts.noteLine, { note }) : "",
      balance: this.deps.debtTexts.ownerBalances(result.statement),
      low_stock: result.lowStock.length > 0
        ? renderTemplate(texts.lowStockLine, { items: result.lowStock.map((item) => `${item.name}: ${item.stock}`).join(", ") })
        : "",
    }));
    for (const owner of this.deps.owners) {
      await this.deps.sender.send(new OutgoingMessage(ChatId.from(owner.toWhatsAppJid()), text));
    }
  }

  private async explain(error: unknown): Promise<ToolResult> {
    if (error instanceof CommandRejected) {
      return { error: "Say which products and how many." };
    }
    if (error instanceof ProductNotFound) {
      const catalog = (await this.deps.products.listActive()).map((product) => product.name.value);
      return { error: `"${error.productName}" is not in the catalog. Nothing was recorded. Retry with the exact name.`, catalog };
    }
    if (error instanceof InsufficientStock) {
      return { error: `Only ${error.available} left of ${error.productName}. Nothing was recorded; the owner was told. Offer the customer what is left.` };
    }
    if (error instanceof DomainError) {
      return { error: "Each item needs a product name and a whole quantity of at least 1." };
    }
    throw error;
  }
}
