import type { Currency } from "../../domain/currency.js";
import type { PaymentMethod } from "../../domain/payment_method.js";
import { PaymentMethodKind } from "../../domain/payment_method_kind.js";
import { renderTemplate } from "../text/render_template.js";

const ORDER = [
  PaymentMethodKind.PAGO_MOVIL, PaymentMethodKind.TRANSFER, PaymentMethodKind.ZELLE,
  PaymentMethodKind.BINANCE, PaymentMethodKind.CASH, PaymentMethodKind.OTHER,
];
const VE_MOBILE = /^(?:58)?0?(4\d{2})(\d{7})$/;
const ID_DOCUMENT = /^([VEJGP])?[\s.-]*(\d[\d.\s]*)$/i;
const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;

export interface PaymentMethodsTexts {
  // Encabezado de cada grupo («📲 *Pago Móvil*»).
  readonly headers: Readonly<Record<PaymentMethodKind, string>>;
  // Marcador {document}.
  readonly idDocument: string;
  // Marcador {holder}.
  readonly holder: string;
  // Marcador {currency}: solo en efectivo y otros, donde la moneda no es obvia.
  readonly currency: string;
  readonly cashWithoutNotes: string;
  readonly separator: string;
}

/**
 * Arma, en código, el texto de los métodos de pago para WhatsApp: agrupados por tipo, una línea por método, sin
 * repetir el banco ni el tipo, y con teléfonos y cédulas siempre en el mismo formato. La asistente lo copia tal cual.
 */
export class PaymentMethodsText {
  constructor(
    private readonly texts: PaymentMethodsTexts,
    private readonly currencyNames: Readonly<Record<Currency, string>>,
  ) {}

  format(methods: readonly PaymentMethod[]): string {
    return ORDER
      .map((kind) => methods.filter((method) => method.kind === kind))
      .filter((group) => group.length > 0)
      .map((group) => [this.texts.headers[group[0].kind], ...group.map((method) => `• ${this.line(method)}`)].join("\n"))
      .join("\n\n");
  }

  private line(method: PaymentMethod): string {
    const head = method.bank
      ? `${method.bank}${method.bankCode ? ` (${method.bankCode})` : ""}`
      : method.kind === PaymentMethodKind.OTHER ? method.name : null;
    const parts = [
      method.phone ? formatPhone(method.phone) : null,
      method.account ? formatAccount(method.account) : null,
      method.email,
      method.idDocument ? renderTemplate(this.texts.idDocument, { document: formatIdDocument(method.idDocument) }) : null,
      method.holder ? renderTemplate(this.texts.holder, { holder: method.holder }) : null,
      method.notes ?? (method.kind === PaymentMethodKind.CASH ? this.texts.cashWithoutNotes : null),
      method.kind === PaymentMethodKind.CASH || method.kind === PaymentMethodKind.OTHER
        ? renderTemplate(this.texts.currency, { currency: this.currencyNames[method.currency] }) : null,
    ].filter((part): part is string => Boolean(part));
    const body = withoutRepeats(parts).join(this.texts.separator);
    return head ? `${head}: ${body}` : body;
  }
}

// Un mismo dato escrito de dos formas («0412-5550202» y «04125550202») se muestra una sola vez.
function withoutRepeats(parts: readonly string[]): string[] {
  const seen = new Set<string>();
  return parts.filter((part) => {
    const key = /\d{6,}/.test(part.replace(/\D/g, "")) ? part.replace(/\D/g, "") : part.toLowerCase();
    const repeated = seen.has(key);
    seen.add(key);
    return !repeated;
  });
}

/** «04145550101», «+58 414-5550101» → «0414-5550101». Otros formatos quedan como vienen. */
export function formatPhone(raw: string): string {
  const match = VE_MOBILE.exec(raw.replace(/\D/g, ""));
  return match ? `0${match[1]}-${match[2]}` : raw;
}

/** «11222333», «V11222333», «v-11.222.333» → «V-11.222.333» (sin letra: «11.222.333»). */
export function formatIdDocument(raw: string): string {
  const match = ID_DOCUMENT.exec(raw.trim());
  if (!match) {
    return raw;
  }
  const digits = match[2].replace(/\D/g, "").replace(THOUSANDS, ".");
  return match[1] ? `${match[1].toUpperCase()}-${digits}` : digits;
}

/** Cuenta de 20 dígitos → «0134-0000-00-0000000000». Otras quedan como vienen. */
export function formatAccount(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 20
    ? `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 10)}-${digits.slice(10)}`
    : raw;
}
