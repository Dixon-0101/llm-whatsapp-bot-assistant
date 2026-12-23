import type { CustomerRepository } from "../ports/customer_repository.js";

// Límite del servicio de transcripción para las pistas.
const MAX_HINTS = 100;

/** Palabras que ayudan a transcribir bien: términos fijos del negocio y los apodos de los clientes. */
export class TranscriptionHints {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly fixedTerms: readonly string[],
  ) {}

  async list(): Promise<string[]> {
    const nicknames = (await this.customers.listAll()).map((customer) => customer.nickname.value);
    return [...new Set([...this.fixedTerms, ...nicknames])].slice(0, MAX_HINTS);
  }
}
