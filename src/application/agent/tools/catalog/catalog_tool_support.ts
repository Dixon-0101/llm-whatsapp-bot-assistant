import type { Currency } from "../../../../domain/currency.js";
import type { Money } from "../../../../domain/money.js";
import type { Product } from "../../../../domain/product.js";
import type { MoneyFormatter } from "../../../debt/money_formatter.js";

/** Cómo se escriben precios y stock para el modelo (con la moneda en palabras: con "$" llegó a decir "pesos"). */
export interface CatalogFormatting {
  readonly money: MoneyFormatter;
  readonly currencyNames: Readonly<Record<Currency, string>>;
}

export function spoken(money: Money, formatting: CatalogFormatting): string {
  return `${formatting.money.formatNumber(money)} ${formatting.currencyNames[money.currency]}`;
}

export function stockText(product: Product): number | string {
  return product.stock ?? "sin control de stock";
}

/** Respuesta cuando el nombre no coincide: la lista del catálogo, para que el modelo reintente con el exacto. */
export function notInCatalog(products: readonly Product[]): Readonly<Record<string, unknown>> {
  return {
    error: "Not in the catalog with that name. Retry with the exact name from this list, or add it with its price.",
    catalog: products.map((product) => product.name.value),
  };
}

// Sin descripción se dice explícito en el dato: con solo una regla en el prompt, el modelo la inventaba por el nombre.
const NO_DESCRIPTION =
  "NONE: you do not know what it is or its ingredients. Do not describe it nor guess from its name; offer a photo or to ask the owner.";

/** Qué es el producto, para el cliente: la descripción de la dueña o la marca de que no hay. */
export function describeForCustomer(product: Product): string {
  return product.description ?? NO_DESCRIPTION;
}

/** «1,25 euros desde 20 unidades», o null si no tiene precio al mayor. */
export function wholesaleText(product: Product, formatting: CatalogFormatting): string | null {
  return product.wholesale
    ? `${spoken(product.wholesale.price, formatting)} c/u desde ${product.wholesale.minQuantity} unidades`
    : null;
}
