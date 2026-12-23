import { DuplicateCustomer } from "../../src/application/errors/duplicate_customer.js";
import type { CustomerRepository } from "../../src/application/ports/customer_repository.js";
import type { Customer } from "../../src/domain/customer.js";
import type { Nickname } from "../../src/domain/nickname.js";
import type { PhoneNumber } from "../../src/domain/phone_number.js";

/** Repositorio de clientes en memoria, con las mismas reglas de unicidad que la base. */
export class InMemoryCustomerRepository implements CustomerRepository {
  private readonly customers = new Map<string, Customer>();

  async add(customer: Customer): Promise<void> {
    const all = [...this.customers.values()];
    if (all.some((existing) => existing.nickname.key === customer.nickname.key)) {
      throw new DuplicateCustomer("nickname");
    }
    if (all.some((existing) => existing.phone.equals(customer.phone))) {
      throw new DuplicateCustomer("phone");
    }
    this.customers.set(customer.id, customer);
  }

  async update(customer: Customer): Promise<void> {
    this.customers.set(customer.id, customer);
  }

  async findById(id: string): Promise<Customer | null> {
    return this.customers.get(id) ?? null;
  }

  async findByNickname(nickname: Nickname): Promise<Customer | null> {
    return [...this.customers.values()].find((customer) => customer.nickname.key === nickname.key) ?? null;
  }

  async findByPhone(phone: PhoneNumber): Promise<Customer | null> {
    return [...this.customers.values()].find((customer) => customer.phone.equals(phone)) ?? null;
  }

  async listAll(): Promise<Customer[]> {
    return [...this.customers.values()];
  }
}
