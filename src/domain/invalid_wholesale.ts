import { DomainError } from "./domain_error.js";

/** Precio al mayor inválido: otra moneda que el precio normal, o cantidad mínima menor a 2. */
export class InvalidWholesale extends DomainError {
  constructor() {
    super("Wholesale price must be in the product currency, with a minimum quantity of at least 2");
  }
}
