import { DomainError } from "./domain_error.js";

/** El apodo está vacío, tiene espacios o es demasiado largo. */
export class InvalidNickname extends DomainError {
  constructor(reason: string) {
    super(`Invalid nickname: ${reason}`);
  }
}
