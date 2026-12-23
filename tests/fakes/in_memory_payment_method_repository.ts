import type { PaymentMethodRepository } from "../../src/application/ports/payment_method_repository.js";
import type { PaymentMethod } from "../../src/domain/payment_method.js";

/** Métodos de pago en memoria (uno por tipo y banco, como en la base). */
export class InMemoryPaymentMethodRepository implements PaymentMethodRepository {
  readonly methods = new Map<string, PaymentMethod>();

  // Como la restricción única (business_id, name_key) de la base: dos métodos distintos no comparten clave.
  async save(method: PaymentMethod): Promise<void> {
    const clash = [...this.methods.values()].find((other) => other.id !== method.id && other.key === method.key);
    if (clash) {
      throw new Error(`duplicate key ${method.key}`);
    }
    this.methods.set(method.id, method);
  }

  async findByKey(key: string): Promise<PaymentMethod | null> {
    return [...this.methods.values()].find((method) => method.key === key) ?? null;
  }

  async listActive(): Promise<PaymentMethod[]> {
    return [...this.methods.values()].filter((method) => method.active).sort((a, b) => a.name.localeCompare(b.name));
  }
}
