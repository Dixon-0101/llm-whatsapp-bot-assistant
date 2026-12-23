import type { Customer } from "../../domain/customer.js";
import { Nickname } from "../../domain/nickname.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import { renderTemplate } from "../text/render_template.js";
import { CommandRejected } from "./command_rejected.js";

/** Busca un cliente por apodo; si no existe, rechaza el comando con un texto que explica cómo registrarlo. */
export class CustomerFinder {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly unknownCustomerText: string,
  ) {}

  async byNickname(raw: string | undefined): Promise<Customer> {
    const nickname = Nickname.from(raw ?? "");
    const customer = await this.customers.findByNickname(nickname);
    if (!customer) {
      throw new CommandRejected(renderTemplate(this.unknownCustomerText, { nickname: nickname.value }));
    }
    return customer;
  }
}
