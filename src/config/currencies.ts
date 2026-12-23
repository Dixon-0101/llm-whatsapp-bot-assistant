import { Currency } from "../domain/currency.js";

/** Cómo escribe la gente cada moneda (sin importar mayúsculas ni tildes). */
export const CURRENCY_ALIASES: ReadonlyMap<string, Currency> = new Map([
  ["usd", Currency.USD],
  ["$", Currency.USD],
  ["dolar", Currency.USD],
  ["dolares", Currency.USD],
  ["bs", Currency.VES],
  ["ves", Currency.VES],
  ["bolivar", Currency.VES],
  ["bolivares", Currency.VES],
  ["eur", Currency.EUR],
  ["€", Currency.EUR],
  ["euro", Currency.EUR],
  ["euros", Currency.EUR],
]);

/** Símbolo con que se muestra cada moneda. */
export const CURRENCY_SYMBOLS: Readonly<Record<Currency, string>> = {
  [Currency.USD]: "$",
  [Currency.VES]: "Bs",
  [Currency.EUR]: "€",
};

/** Nombre de cada moneda, como se dice en una conversación. */
export const CURRENCY_NAMES: Readonly<Record<Currency, string>> = {
  [Currency.USD]: "dólares",
  [Currency.VES]: "bolívares",
  [Currency.EUR]: "euros",
};

export const DISPLAY_LOCALE = "es-VE";
