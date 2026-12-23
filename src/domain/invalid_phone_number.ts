import { DomainError } from "./domain_error.js";

/** El teléfono no tiene un formato reconocible. No incluye el valor: es un dato personal. */
export class InvalidPhoneNumber extends DomainError {
  constructor() {
    super("Phone number has an invalid format");
  }
}
