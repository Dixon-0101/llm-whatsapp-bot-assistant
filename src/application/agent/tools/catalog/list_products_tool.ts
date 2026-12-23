import type { ProductMediaRepository } from "../../../ports/product_media_repository.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { type CatalogFormatting, spoken, stockText, wholesaleText } from "./catalog_tool_support.js";

/** El catálogo completo para la dueña: precios y stock exacto. */
export class ListProductsTool implements AgentTool {
  readonly changesData = false;

  constructor(
    readonly definition: ToolDefinition,
    private readonly products: ProductRepository,
    private readonly formatting: CatalogFormatting,
    private readonly media: ProductMediaRepository | null = null,
  ) {}

  async execute(): Promise<ToolResult> {
    const products = await this.products.listActive();
    const media = (await this.media?.countByProduct()) ?? new Map<string, number>();
    return {
      products: products.map((product) => ({
        name: product.name.value,
        price: spoken(product.price, this.formatting),
        stock: stockText(product),
        description: product.description ?? "sin descripción",
        ...(product.wholesale ? { wholesale: wholesaleText(product, this.formatting) } : {}),
        ...(media.get(product.id) ? { photos_and_videos: media.get(product.id) } : {}),
      })),
    };
  }
}
