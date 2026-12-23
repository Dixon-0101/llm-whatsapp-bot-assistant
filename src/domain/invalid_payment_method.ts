import { DomainError } from "./domain_error.js";

/** Al método de pago le faltan datos para su tipo (p. ej. un Pago Móvil sin cédula). */
export class InvalidPaymentMethod extends DomainError {
  constructor(readonly missing: readonly string[]) {
    super(`Payment method is missing: ${missing.join(", ")}`);
  }
}
