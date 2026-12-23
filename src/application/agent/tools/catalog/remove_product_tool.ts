import { DomainError } from "../../../../domain/domain_error.js";
import { ProductName } from "../../../../domain/product_name.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";
import { notInCatalog } from "./catalog_tool_support.js";

/** Quita un producto del catálogo (no se borra: las ventas viejas lo siguen mencionando). */
export class RemoveProductTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly products: ProductRepository,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>): Promise<ToolResult> {
    try {
      const product = await this.products.findByName(ProductName.from(textArg(args, "name")));
      if (!product?.active) {
        return notInCatalog(await this.products.listActive());
      }
      await this.products.save(product.with({ active: false }));
      return { removed: product.name.value };
    } catch (error) {
      if (error instanceof DomainError) {
        return { error: "Invalid product name." };
      }
      throw error;
    }
  }
}
