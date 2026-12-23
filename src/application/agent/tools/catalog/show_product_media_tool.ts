import { DomainError } from "../../../../domain/domain_error.js";
import { MessageText } from "../../../../domain/message_text.js";
import { OutgoingMessage } from "../../../../domain/outgoing_message.js";
import { ProductName } from "../../../../domain/product_name.js";
import type { MessageSender } from "../../../ports/message_sender.js";
import type { ProductMediaRepository } from "../../../ports/product_media_repository.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import { renderTemplate } from "../../../text/render_template.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolContext } from "../../tool_context.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";
import { type CatalogFormatting, describeForCustomer, notInCatalog, spoken } from "./catalog_tool_support.js";

const RESEND_WINDOW_MS = 30 * 60 * 1000;

/**
 * Envía al chat las fotos y videos de un producto, juntos en un álbum (con su nombre y precio como pie), cuando
 * alguien quiere verlo. Se envían antes de la respuesta de la asistente.
 */
export class ShowProductMediaTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly products: ProductRepository,
    private readonly media: ProductMediaRepository,
    private readonly sender: MessageSender,
    private readonly formatting: CatalogFormatting,
    // Marcadores {name} {price}.
    private readonly captionTemplate: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // Último envío por chat y producto: «¿solo tienes esa foto?» no debe reenviar la misma (pasó tres veces seguidas).
  private readonly lastSent = new Map<string, number>();

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    try {
      const product = await this.products.findByName(ProductName.from(textArg(args, "product")));
      if (!product?.active) {
        return notInCatalog(await this.products.listActive());
      }
      const files = await this.media.listFor(product.id);
      if (files.length === 0) {
        return { sent: 0, description: describeForCustomer(product), note: `${product.name.value} has no photos or videos yet. Offer to ask the owner.` };
      }
      const key = `${context.message.chatId.value}/${product.id}`;
      const sentAt = this.lastSent.get(key);
      if (sentAt !== undefined && this.now().getTime() - sentAt < RESEND_WINDOW_MS && args.resend !== true) {
        return {
          sent: 0,
          already_sent: true,
          description: describeForCustomer(product),
          photos_and_videos: files.length,
          note: `You already sent all ${files.length} of ${product.name.value} in this chat a moment ago and there are no ` +
            "others. Do not send them again: say that is what you have for now and offer to ask the owner for more.",
        };
      }
      this.lastSent.set(key, this.now().getTime());
      const caption = MessageText.from(renderTemplate(this.captionTemplate, {
        name: product.name.value, price: spoken(product.price, this.formatting),
      }));
      // Todas las fotos y videos del producto juntos (un álbum si son varios); otro producto, otro álbum.
      await this.sender.send(new OutgoingMessage(context.message.chatId, caption, null,
        files.map((file) => ({ kind: file.kind, data: file.data, mimeType: file.mimeType }))));
      return { sent: files.length, photos_and_videos: files.length, product: product.name.value,
        description: describeForCustomer(product), note: "Already sent to the chat. Now reply with one short line (e.g. ask if they want to order some), without repeating the caption or price." };
    } catch (error) {
      if (error instanceof DomainError) {
        return { error: "Invalid product name." };
      }
      throw error;
    }
  }
}
