import { randomUUID } from "node:crypto";
import type { Currency } from "../../../../domain/currency.js";
import { DomainError } from "../../../../domain/domain_error.js";
import { Money } from "../../../../domain/money.js";
import { Product, type Wholesale } from "../../../../domain/product.js";
import { ProductName } from "../../../../domain/product_name.js";
import { parseUnits } from "../../../../domain/quantity.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolContext } from "../../tool_context.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";
import { type CatalogFormatting, spoken, stockText, wholesaleText } from "./catalog_tool_support.js";

/**
 * Agrega un producto o le cambia el precio o la descripción (y, si se indica, fija su stock). Reactiva uno quitado.
 * Un producto nuevo necesita precio; a uno existente se le puede cambiar solo la descripción.
 */
export class UpsertProductTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly products: ProductRepository,
    private readonly defaultCurrency: Currency,
    private readonly formatting: CatalogFormatting,
    private readonly newId: () => string = randomUUID,
  ) {}

  // Precio al mayor: se fija con precio y cantidad mínima, se quita con `remove_wholesale`, y si no se dice nada se
  // conserva el que tenía.
  private wholesale(args: Readonly<Record<string, unknown>>, price: Money, current: Wholesale | null): Wholesale | null {
    if (args.remove_wholesale === true) {
      return null;
    }
    const wholesalePrice = textArg(args, "wholesale_price");
    if (!wholesalePrice && (args.wholesale_min_quantity === undefined || args.wholesale_min_quantity === null)) {
      // Si cambió la moneda del precio, el al mayor anterior ya no sirve: el producto lo rechaza y se pide uno nuevo.
      return current;
    }
    return {
      price: wholesalePrice ? Money.parsePositive(wholesalePrice, price.currency) : current?.price ?? price,
      minQuantity: args.wholesale_min_quantity === undefined || args.wholesale_min_quantity === null
        ? current?.minQuantity ?? 0
        : parseUnits(args.wholesale_min_quantity, { allowZero: false }),
    };
  }

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    try {
      const name = ProductName.from(textArg(args, "name"));
      const existing = await this.products.findByName(name);
      const priceText = textArg(args, "price");
      if (!existing && !priceText) {
        return { error: "A new product needs its price: ask the owner." };
      }
      const currency = (textArg(args, "currency").toUpperCase() || existing?.price.currency || this.defaultCurrency) as Currency;
      const price = priceText ? Money.parsePositive(priceText, currency) : existing!.price;
      const description = textArg(args, "description") || existing?.description || null;
      const wholesale = this.wholesale(args, price, existing?.wholesale ?? null);
      const stock = args.stock === undefined || args.stock === null || args.stock === ""
        ? undefined
        : parseUnits(args.stock, { allowZero: true });
      // Si lo encontró por su singular o plural, conserva el nombre del catálogo (no lo renombra a «Tortas»).
      const product = existing
        ? existing.with({ name: existing.name.key === name.key ? name : existing.name, price, description, wholesale, active: true })
        : new Product({ id: this.newId(), name, price, stock: null, active: true, description, wholesale });
      await this.products.save(product);
      if (stock !== undefined) {
        await this.products.count(product.id, stock, context.nextOperationId());
      }
      const saved = stock !== undefined ? product.with({ stock }) : product;
      return {
        saved: true, created: !existing, name: saved.name.value, price: spoken(saved.price, this.formatting),
        stock: stockText(saved), description: saved.description ?? "sin descripción",
        wholesale: wholesaleText(saved, this.formatting) ?? "sin precio al mayor",
      };
    } catch (error) {
      if (error instanceof DomainError) {
        return { error: "Invalid name, price, stock or wholesale. Prices are money (e.g. \"1,50\"), stock a whole number, the " +
          "wholesale minimum at least 2, and the wholesale price in the same currency." };
      }
      throw error;
    }
  }
}
