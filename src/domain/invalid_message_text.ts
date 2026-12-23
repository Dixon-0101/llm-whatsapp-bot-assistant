import { DomainError } from "./domain_error.js";

/** El texto del mensaje está vacío o excede el máximo permitido. */
export class InvalidMessageText extends DomainError {
  constructor(reason: string) {
    super(`Invalid message text: ${reason}`);
  }
}
