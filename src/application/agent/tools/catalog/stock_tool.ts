import { DomainError } from "../../../../domain/domain_error.js";
import { ProductName } from "../../../../domain/product_name.js";
import { parseUnits } from "../../../../domain/quantity.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolContext } from "../../tool_context.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";
import { notInCatalog } from "./catalog_tool_support.js";

export enum StockAction {
  // Llegó mercancía: suma unidades.
  RESTOCK = "restock",
  // Conteo físico: fija el número exacto (o quita el control de stock).
  COUNT = "count",
}

/** Inventario de un producto: sumar lo que llegó o fijar lo que hay. */
export class StockTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly action: StockAction,
    private readonly products: ProductRepository,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    try {
      const product = await this.products.findByName(ProductName.from(textArg(args, "name")));
      if (!product?.active) {
        return notInCatalog(await this.products.listActive());
      }
      if (this.action === StockAction.RESTOCK) {
        const units = parseUnits(args.quantity, { allowZero: false });
        const stock = await this.products.restock(product.id, units, context.nextOperationId());
        return { name: product.name.value, added: units, stock };
      }
      const untracked = args.untracked === true || String(args.untracked) === "true";
      const units = untracked ? null : parseUnits(args.quantity, { allowZero: true });
      await this.products.count(product.id, units, context.nextOperationId());
      return { name: product.name.value, stock: units ?? "sin control de stock" };
    } catch (error) {
      if (error instanceof DomainError) {
        return { error: "quantity must be a whole number of units" };
      }
      throw error;
    }
  }
}
