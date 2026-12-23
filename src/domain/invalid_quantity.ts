import { DomainError } from "./domain_error.js";

/** Una cantidad de unidades no es un entero válido. */
export class InvalidQuantity extends DomainError {
  constructor(reason: string) {
    super(`Invalid quantity: ${reason}`);
  }
}
