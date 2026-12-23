import { InvalidPaymentReference } from "./invalid_payment_reference.js";

const SEPARATORS = /[\s.\-/]/g;
const VALID = /^[A-Z0-9]{4,30}$/;

/** Número de referencia de un pago (Pago Móvil, transferencia). Sin espacios ni guiones, en mayúsculas. */
export class PaymentReference {
  private constructor(readonly value: string) {}

  static from(raw: string): PaymentReference {
    const normalized = raw.replace(SEPARATORS, "").toUpperCase();
    if (!VALID.test(normalized)) {
      throw new InvalidPaymentReference();
    }
    return new PaymentReference(normalized);
  }
}
