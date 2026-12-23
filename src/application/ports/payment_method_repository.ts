import type { PaymentMethod } from "../../domain/payment_method.js";

/** Métodos de pago de UN comercio. */
export interface PaymentMethodRepository {
  /** Crea o actualiza (por id). */
  save(method: PaymentMethod): Promise<void>;
  /** Por su clave de tipo y banco (`keyOf`), activo o no. */
  findByKey(key: string): Promise<PaymentMethod | null>;
  listActive(): Promise<PaymentMethod[]>;
}
