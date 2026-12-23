import type { Customer } from "../../domain/customer.js";
import type { Nickname } from "../../domain/nickname.js";
import type { PhoneNumber } from "../../domain/phone_number.js";

/** Clientes de UN comercio (la implementación ya viene acotada a su `business_id`). */
export interface CustomerRepository {
  /** Guarda un cliente nuevo. Lanza `DuplicateCustomer` si el apodo o el teléfono ya existen. */
  add(customer: Customer): Promise<void>;
  /** Actualiza los datos que cambian (p. ej. `firstContactedAt`). */
  update(customer: Customer): Promise<void>;
  findById(id: string): Promise<Customer | null>;
  findByNickname(nickname: Nickname): Promise<Customer | null>;
  findByPhone(phone: PhoneNumber): Promise<Customer | null>;
  listAll(): Promise<Customer[]>;
}
