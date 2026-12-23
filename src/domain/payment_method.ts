import type { Currency } from "./currency.js";
import { nameKey, tidyName } from "./display_name.js";
import { InvalidPaymentMethod } from "./invalid_payment_method.js";
import { PaymentMethodKind } from "./payment_method_kind.js";

const MAX_FIELD = 120;
const MAX_NOTES = 500;

export interface PaymentMethodFields {
  readonly bank?: string | null;
  readonly bankCode?: string | null;
  readonly phone?: string | null;
  readonly idDocument?: string | null;
  readonly account?: string | null;
  readonly email?: string | null;
  readonly holder?: string | null;
  readonly notes?: string | null;
}

export interface PaymentMethodProps extends PaymentMethodFields {
  readonly id: string;
  readonly kind: PaymentMethodKind;
  // Cómo se llama al hablar de él («Pago Móvil Banesco»); lo arma quien lo crea.
  readonly name: string;
  readonly currency: Currency;
  readonly active: boolean;
}

type Field = keyof PaymentMethodFields;

// Lo mínimo que necesita un cliente para pagar por cada tipo. Una lista dentro de otra = basta uno de ellos.
const REQUIRED: Record<PaymentMethodKind, readonly (Field | readonly Field[])[]> = {
  [PaymentMethodKind.PAGO_MOVIL]: ["bank", "phone", "idDocument"],
  [PaymentMethodKind.TRANSFER]: ["bank", "account", "idDocument"],
  [PaymentMethodKind.ZELLE]: [["email", "phone"]],
  [PaymentMethodKind.BINANCE]: [["email", "account"]],
  [PaymentMethodKind.CASH]: [],
  [PaymentMethodKind.OTHER]: ["notes"],
};

// Datos que tienen sentido en cada tipo; los demás se descartan (el modelo llegó a poner el teléfono del Pago Móvil
// también como «cuenta», y salía dos veces).
const ALLOWED: Record<PaymentMethodKind, readonly Field[]> = {
  [PaymentMethodKind.PAGO_MOVIL]: ["bank", "bankCode", "phone", "idDocument", "holder", "notes"],
  [PaymentMethodKind.TRANSFER]: ["bank", "bankCode", "account", "idDocument", "holder", "notes"],
  [PaymentMethodKind.ZELLE]: ["email", "phone", "holder", "notes"],
  [PaymentMethodKind.BINANCE]: ["email", "account", "holder", "notes"],
  [PaymentMethodKind.CASH]: ["notes"],
  [PaymentMethodKind.OTHER]: ["notes"],
};

/**
 * Una forma de pagarle al comercio, por campos. Un Pago Móvil pide banco, teléfono y cédula; una transferencia,
 * banco, cuenta y cédula; Zelle, correo o teléfono; Binance, correo o Pay ID; otro, una nota.
 */
export class PaymentMethod implements PaymentMethodFields {
  readonly id: string;
  readonly kind: PaymentMethodKind;
  readonly name: string;
  readonly currency: Currency;
  readonly active: boolean;
  readonly bank: string | null;
  readonly bankCode: string | null;
  readonly phone: string | null;
  readonly idDocument: string | null;
  readonly account: string | null;
  readonly email: string | null;
  readonly holder: string | null;
  readonly notes: string | null;

  constructor(props: PaymentMethodProps) {
    this.id = props.id;
    this.kind = props.kind;
    this.name = tidyName(props.name);
    this.currency = props.currency;
    this.active = props.active;
    const allowed = new Set(ALLOWED[this.kind]);
    const field = (name: Field, max = MAX_FIELD) => (allowed.has(name) ? clean(props[name], max) : null);
    this.bank = field("bank");
    this.bankCode = field("bankCode");
    this.phone = field("phone");
    this.idDocument = field("idDocument");
    this.account = field("account");
    this.email = field("email");
    this.holder = field("holder");
    this.notes = field("notes", MAX_NOTES);
    const missing = REQUIRED[this.kind]
      .map((rule): readonly Field[] => (typeof rule === "string" ? [rule] : rule))
      .filter((fields) => fields.every((field) => !this[field]))
      .map((fields) => fields.join(" or "));
    if (missing.length > 0 || !this.name) {
      throw new InvalidPaymentMethod(missing.length > 0 ? missing : ["name"]);
    }
  }

  /**
   * Un método por tipo y banco: «Pago Móvil Banesco» y «Pago Móvil Venezuela» son dos; un segundo Zelle reemplaza al
   * primero. Los de tipo «otro» no tienen banco: se distinguen por su nombre.
   */
  get key(): string {
    return keyOf(this.kind, this.kind === PaymentMethodKind.OTHER ? this.name : this.bank);
  }

  with(changes: Partial<Omit<PaymentMethodProps, "id">>): PaymentMethod {
    return new PaymentMethod({ ...this, ...changes });
  }
}

export function keyOf(kind: PaymentMethodKind, bank: string | null | undefined): string {
  return `${kind}/${nameKey(tidyName(bank ?? ""))}`;
}

function clean(value: string | null | undefined, max: number): string | null {
  const text = value?.trim();
  return text ? text.slice(0, max) : null;
}
