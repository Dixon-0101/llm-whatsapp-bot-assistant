import { randomUUID } from "node:crypto";
import { DomainError } from "../../../../domain/domain_error.js";
import type { IncomingMessage } from "../../../../domain/incoming_message.js";
import { ProductMedia } from "../../../../domain/product_media.js";
import { ProductName } from "../../../../domain/product_name.js";
import type { ProductMediaRepository } from "../../../ports/product_media_repository.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolContext } from "../../tool_context.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";
import { notInCatalog } from "./catalog_tool_support.js";

/**
 * La dueña manda una foto o un video de un producto («foto de la torta de chocolate») y queda guardado para
 * mostrárselo a los clientes. Solo existe en mensajes que traen foto o video.
 */
export class AddProductMediaTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly products: ProductRepository,
    private readonly media: ProductMediaRepository,
    private readonly maxPerProduct: number,
    private readonly now: () => Date,
    private readonly newId: () => string = randomUUID,
  ) {}

  isAvailableFor(message: IncomingMessage): boolean {
    return message.image !== null || message.video !== null;
  }

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    const { image, video } = context.message;
    const file = video ?? image;
    if (!file) {
      return { error: "This message has no photo or video." };
    }
    try {
      const product = await this.products.findByName(ProductName.from(textArg(args, "product")));
      if (!product?.active) {
        return notInCatalog(await this.products.listActive());
      }
      const existing = await this.media.listFor(product.id);
      if (existing.length >= this.maxPerProduct) {
        return { error: `${product.name.value} already has ${existing.length} photos/videos (the maximum). Ask whether to remove them first.` };
      }
      const added = await this.media.add(new ProductMedia({
        id: this.newId(),
        productId: product.id,
        data: file.data,
        mimeType: file.mimeType,
        createdAt: this.now(),
        sourceMessageId: context.nextOperationId(),
      }));
      return { saved: added, product: product.name.value, kind: video ? "video" : "foto", total: existing.length + (added ? 1 : 0) };
    } catch (error) {
      if (error instanceof DomainError) {
        return { error: "Invalid product name." };
      }
      throw error;
    }
  }
}
