import type { Currency } from "./currency.js";
import { Currency as Currencies } from "./currency.js";
import { InvalidMoney } from "./invalid_money.js";
import { Money } from "./money.js";

const DECIMAL_TEXT = /^(\d+)(?:\.(\d+))?$/;
const HUNDREDTHS = 100n;
const ROUND_UP_FROM = 5;

/**
 * Tasa BCV como la usa el comercio: bolívares por 1 unidad de otra moneda, con DOS decimales. Se redondea
 * mirando el tercer decimal (regla del 5: 5 o más sube, 4 o menos baja): 918,7662 → 918,77.
 * Las conversiones se hacen con esta tasa (dólares × tasa; bolívares ÷ tasa), en enteros: sin coma flotante.
 */
export class BolivarRate {
  private constructor(
    readonly currency: Currency,
    // Bolívares por unidad × 100 (918,77 → 91877).
    private readonly hundredths: bigint,
  ) {}

  /** Desde la tasa completa que da la API ("918.7662000000000000"). */
  static fromText(currency: Currency, text: string): BolivarRate {
    const match = DECIMAL_TEXT.exec(text.trim());
    if (!match) {
      throw new InvalidMoney("unrecognized rate");
    }
    const decimals = (match[2] ?? "").padEnd(3, "0");
    const roundsUp = Number(decimals[2]) >= ROUND_UP_FROM ? 1n : 0n;
    const hundredths = BigInt(match[1]) * HUNDREDTHS + BigInt(decimals.slice(0, 2)) + roundsUp;
    if (hundredths <= 0n) {
      throw new InvalidMoney("rate must be positive");
    }
    return new BolivarRate(currency, hundredths);
  }

  /** "918.77". */
  toText(): string {
    const cents = String(this.hundredths % HUNDREDTHS).padStart(2, "0");
    return `${this.hundredths / HUNDREDTHS}.${cents}`;
  }

  /** Monto en esta moneda → bolívares (monto × tasa), redondeado al céntimo (regla del 5). */
  toBolivares(amount: Money): Money {
    const bolivarCents = divideRoundingHalfUp(BigInt(amount.minorUnits) * this.hundredths, HUNDREDTHS);
    return Money.fromMinorUnits(Number(bolivarCents), Currencies.VES);
  }

  /** Bolívares → esta moneda (bolívares ÷ tasa), redondeado al céntimo (regla del 5). */
  fromBolivares(bolivares: Money): Money {
    const cents = divideRoundingHalfUp(BigInt(bolivares.minorUnits) * HUNDREDTHS, this.hundredths);
    return Money.fromMinorUnits(Number(cents), this.currency);
  }
}

// Montos positivos: (2a + b) / 2b redondea a la mitad hacia arriba.
function divideRoundingHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}
