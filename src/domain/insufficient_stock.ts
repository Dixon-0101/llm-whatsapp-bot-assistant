import { DomainError } from "./domain_error.js";

/** No hay unidades suficientes para la venta: no se anota nada. */
export class InsufficientStock extends DomainError {
  constructor(
    readonly productName: string,
    readonly available: number,
  ) {
    super(`Insufficient stock for ${productName}: ${available} left`);
  }
}
