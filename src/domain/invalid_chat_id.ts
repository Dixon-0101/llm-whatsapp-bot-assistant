import { DomainError } from "./domain_error.js";

/** El identificador de chat no tiene formato de JID. No incluye el valor: es un dato personal. */
export class InvalidChatId extends DomainError {
  constructor() {
    super("Chat id has an invalid format");
  }
}
