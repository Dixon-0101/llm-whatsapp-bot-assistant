import { DomainError } from "./domain_error.js";

/** Un monto no se pudo interpretar o no es válido (cero, negativo, demasiados decimales). */
export class InvalidMoney extends DomainError {
  constructor(reason: string) {
    super(`Invalid money: ${reason}`);
  }
}
