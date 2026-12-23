import { DomainError } from "./domain_error.js";

/** La referencia del pago no tiene un formato reconocible. */
export class InvalidPaymentReference extends DomainError {
  constructor() {
    super("Payment reference must have 4 to 30 letters or digits");
  }
}
