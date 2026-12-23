import { DomainError } from "../../../../domain/domain_error.js";
import { ProductName } from "../../../../domain/product_name.js";
import type { ProductMediaRepository } from "../../../ports/product_media_repository.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";
import { notInCatalog } from "./catalog_tool_support.js";

/** La dueña borra las fotos y videos de un producto (p. ej. para cambiarlas por nuevas). */
export class RemoveProductMediaTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly products: ProductRepository,
    private readonly media: ProductMediaRepository,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>): Promise<ToolResult> {
    try {
      const product = await this.products.findByName(ProductName.from(textArg(args, "product")));
      if (!product) {
        return notInCatalog(await this.products.listActive());
      }
      return { removed: await this.media.removeAllFor(product.id), product: product.name.value };
    } catch (error) {
      if (error instanceof DomainError) {
        return { error: "Invalid product name." };
      }
      throw error;
    }
  }
}
