import { DomainError } from "./domain_error.js";

/** El nombre del producto está vacío o es demasiado largo. */
export class InvalidProductName extends DomainError {
  constructor() {
    super("Product name must have 2 to 80 characters");
  }
}
