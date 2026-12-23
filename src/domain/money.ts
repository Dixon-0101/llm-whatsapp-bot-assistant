import type { Currency } from "./currency.js";
import { CurrencyMismatch } from "./currency_mismatch.js";
import { InvalidMoney } from "./invalid_money.js";

const MINOR_UNITS_PER_UNIT = 100;
// Un separador seguido de 1 o 2 dígitos al final es decimal; seguido de 3, es de miles.
const DECIMAL_PART = /[.,](\d{1,2})$/;
// Formato máquina ("7350.13"), el que usan las APIs: punto decimal, sin separador de miles.
const DECIMAL_TEXT = /^(\d+)(?:\.(\d{1,2}))?$/;
const AMOUNT_TEXT = /^\d{1,3}([.,]?\d{3})*([.,]\d{1,2})?$|^\d+([.,]\d{1,2})?$/;

/**
 * Monto exacto en una moneda. Se guarda en centavos enteros: nunca hay errores de redondeo
 * (equivale al `Decimal` de las buenas prácticas). Puede ser negativo solo como resultado de restar.
 */
export class Money {
  private constructor(
    readonly minorUnits: number,
    readonly currency: Currency,
  ) {}

  static zero(currency: Currency): Money {
    return new Money(0, currency);
  }

  static fromMinorUnits(minorUnits: number, currency: Currency): Money {
    if (!Number.isSafeInteger(minorUnits)) {
      throw new InvalidMoney("minor units must be a safe integer");
    }
    return new Money(minorUnits, currency);
  }

  /** Interpreta texto escrito por una persona: "15", "15,50", "1.500", "1.500,75", "1500.75". */
  static parsePositive(text: string, currency: Currency): Money {
    const trimmed = text.trim();
    if (!AMOUNT_TEXT.test(trimmed)) {
      throw new InvalidMoney("unrecognized amount format");
    }
    const minorUnits = toMinorUnits(trimmed);
    if (minorUnits <= 0) {
      throw new InvalidMoney("amount must be greater than zero");
    }
    return Money.fromMinorUnits(minorUnits, currency);
  }

  /** Lee un monto en formato máquina ("7350.13", "0.5"). Admite cero; no admite negativos. */
  static fromDecimalText(text: string, currency: Currency): Money {
    const match = DECIMAL_TEXT.exec(text.trim());
    if (!match) {
      throw new InvalidMoney("unrecognized decimal amount");
    }
    const cents = (match[2] ?? "").padEnd(2, "0");
    return Money.fromMinorUnits(Number(match[1]) * MINOR_UNITS_PER_UNIT + Number(cents), currency);
  }

  /** Monto exacto en formato máquina ("8.50"), sin pasar por números de coma flotante. */
  toDecimalText(): string {
    const sign = this.minorUnits < 0 ? "-" : "";
    const absolute = Math.abs(this.minorUnits);
    const cents = String(absolute % MINOR_UNITS_PER_UNIT).padStart(2, "0");
    return `${sign}${Math.floor(absolute / MINOR_UNITS_PER_UNIT)}.${cents}`;
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.fromMinorUnits(this.minorUnits + other.minorUnits, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.fromMinorUnits(this.minorUnits - other.minorUnits, this.currency);
  }

  /** El monto multiplicado por una cantidad entera de unidades (precio × cantidad). */
  times(units: number): Money {
    if (!Number.isInteger(units) || units < 0) {
      throw new InvalidMoney("units must be a non-negative integer");
    }
    return Money.fromMinorUnits(this.minorUnits * units, this.currency);
  }

  isZero(): boolean {
    return this.minorUnits === 0;
  }

  /** Valor en unidades (p. ej. 15.5) solo para mostrar; nunca para calcular. */
  toDisplayNumber(): number {
    return this.minorUnits / MINOR_UNITS_PER_UNIT;
  }

  equals(other: Money): boolean {
    return this.currency === other.currency && this.minorUnits === other.minorUnits;
  }

  private assertSameCurrency(other: Money): void {
    if (other.currency !== this.currency) {
      throw new CurrencyMismatch(this.currency, other.currency);
    }
  }
}

function toMinorUnits(text: string): number {
  const decimalMatch = DECIMAL_PART.exec(text);
  const decimals = decimalMatch ? decimalMatch[1].padEnd(2, "0") : "00";
  const integerText = decimalMatch ? text.slice(0, decimalMatch.index) : text;
  const integerPart = Number(integerText.replace(/[.,]/g, ""));
  return integerPart * MINOR_UNITS_PER_UNIT + Number(decimals);
}
