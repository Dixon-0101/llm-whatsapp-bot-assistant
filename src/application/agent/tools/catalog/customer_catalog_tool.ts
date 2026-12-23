import { Currency } from "../../../../domain/currency.js";
import type { BolivarRate } from "../../../../domain/bolivar_rate.js";
import type { Product } from "../../../../domain/product.js";
import { ExchangeRateUnavailable } from "../../../errors/exchange_rate_unavailable.js";
import type { ExchangeRates } from "../../../ports/exchange_rates.js";
import type { ProductMediaRepository } from "../../../ports/product_media_repository.js";
import type { ProductRepository } from "../../../ports/product_repository.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { type CatalogFormatting, describeForCustomer, spoken, wholesaleText } from "./catalog_tool_support.js";

/**
 * El catálogo para los clientes: precio en su moneda y en bolívares (tasa BCV, regla del 5) y si hay
 * disponibilidad ("disponible", "últimas unidades", "agotado" o "por encargo") y cuántas quedan, para que el cliente
 * pueda pedir sabiendo lo que hay (decisión del 22-nov-2026: antes no se mostraba y Asistente no sabía responder).
 */
export class CustomerCatalogTool implements AgentTool {
  readonly changesData = false;

  constructor(
    readonly definition: ToolDefinition,
    private readonly products: ProductRepository,
    private readonly rates: ExchangeRates,
    private readonly formatting: CatalogFormatting,
    private readonly lowStockThreshold: number,
    // Para decir qué productos tienen fotos o videos (se envían con la herramienta de mostrar).
    private readonly media: ProductMediaRepository | null = null,
  ) {}

  async execute(): Promise<ToolResult> {
    const products = await this.products.listActive();
    const rates = await this.bolivarRates(products);
    const media = (await this.media?.countByProduct()) ?? new Map<string, number>();
    return {
      products: products.map((product) => ({
        ...this.describe(product, rates.get(product.price.currency)),
        ...(media.get(product.id) ? { has_photos: true } : {}),
      })),
      ...(rates.size === 0 && products.some((p) => p.price.currency !== Currency.VES)
        ? { note: "BCV rate not available now: give prices only in their currency" } : {}),
    };
  }

  private describe(product: Product, rate: BolivarRate | undefined): ToolResult {
    const inBolivares = rate ? spoken(rate.toBolivares(product.price), this.formatting) : null;
    return {
      name: product.name.value,
      price: spoken(product.price, this.formatting),
      ...(inBolivares ? { in_bolivares: inBolivares } : {}),
      ...(product.wholesale ? {
        wholesale: wholesaleText(product, this.formatting),
        ...(rate ? { wholesale_in_bolivares: spoken(rate.toBolivares(product.wholesale.price), this.formatting) } : {}),
      } : {}),
      availability: this.availability(product),
      // Sin descripción, se dice explícito en el dato: con solo una regla en el prompt, el modelo la inventaba por el nombre.
      description: describeForCustomer(product),
      ...(product.isAvailable && product.stock !== null ? { units_left: product.stock } : {}),
    };
  }

  private availability(product: Product): string {
    if (!product.isAvailable) {
      return "agotado";
    }
    if (product.stock === null) {
      return "por encargo";
    }
    return product.stock <= this.lowStockThreshold ? "últimas unidades" : "disponible";
  }

  // Una consulta de tasa por moneda (no una por producto).
  private async bolivarRates(products: readonly Product[]): Promise<Map<Currency, BolivarRate>> {
    const currencies = new Set(products.map((p) => p.price.currency).filter((c) => c !== Currency.VES));
    const rates = new Map<Currency, BolivarRate>();
    for (const currency of currencies) {
      try {
        rates.set(currency, (await this.rates.bolivarRate(currency)).rate);
      } catch (error) {
        if (!(error instanceof ExchangeRateUnavailable)) {
          throw error;
        }
      }
    }
    return rates;
  }
}
