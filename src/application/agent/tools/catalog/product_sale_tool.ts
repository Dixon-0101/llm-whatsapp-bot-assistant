import { DomainError } from "../../../../domain/domain_error.js";
import { InsufficientStock } from "../../../../domain/insufficient_stock.js";
import { parseUnits } from "../../../../domain/quantity.js";
import type { ItemizedSaleService, SaleItemRequest } from "../../../catalog/itemized_sale_service.js";
import { CommandRejected } from "../../../commands/command_rejected.js";
import type { CustomerFinder } from "../../../commands/customer_finder.js";
import type { DebtTextFormatter } from "../../../debt/debt_text_formatter.js";
import { ProductNotFound } from "../../../errors/product_not_found.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolContext } from "../../tool_context.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";
import { type CatalogFormatting, spoken } from "./catalog_tool_support.js";

/** Venta por productos del catálogo: el código calcula el total y descuenta el stock (nunca el modelo). */
export class ProductSaleTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly sales: ItemizedSaleService,
    private readonly finder: CustomerFinder,
    private readonly products: ProductRepository,
    private readonly debtTexts: DebtTextFormatter,
    private readonly formatting: CatalogFormatting,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    try {
      const customer = await this.finder.byNickname(textArg(args, "nickname"));
      const result = await this.sales.record({
        customer,
        items: parseItems(args.items),
        note: textArg(args, "note") || null,
        operationId: context.nextOperationId(),
      });
      if (!result.isNew) {
        return { result: "This sale was already recorded." };
      }
      return {
        recorded: result.lines.map((line) =>
          `${line.quantity} × ${line.product.name.value} (${spoken(line.unitPrice, this.formatting)} c/u${line.wholesale ? ", al mayor" : ""}) = ${spoken(line.total, this.formatting)}`),
        total: result.totals.map((money) => spoken(money, this.formatting)).join(" + "),
        balance: this.debtTexts.ownerBalance(customer, result.statement),
        low_stock: result.lowStock.map((item) => `${item.name}: quedan ${item.stock}`),
      };
    } catch (error) {
      return this.explain(error);
    }
  }

  private async explain(error: unknown): Promise<ToolResult> {
    if (error instanceof CommandRejected) {
      return { result: error.reply };
    }
    if (error instanceof ProductNotFound) {
      const catalog = (await this.products.listActive()).map((product) => product.name.value);
      return { error: `"${error.productName}" is not in the catalog. Nothing was recorded.`, catalog };
    }
    if (error instanceof InsufficientStock) {
      return { error: `Only ${error.available} left of ${error.productName}. Nothing was recorded.` };
    }
    if (error instanceof DomainError) {
      return { error: "Each item needs a product name and a whole quantity of at least 1." };
    }
    throw error;
  }
}

export function parseItems(raw: unknown): SaleItemRequest[] {
  const items = Array.isArray(raw) ? raw : [];
  if (items.length === 0) {
    throw new CommandRejected("No items: say which products and how many.");
  }
  return items.map((item) => ({
    productName: String((item as Record<string, unknown>)?.product ?? ""),
    quantity: parseUnits((item as Record<string, unknown>)?.quantity, { allowZero: false }),
  }));
}
