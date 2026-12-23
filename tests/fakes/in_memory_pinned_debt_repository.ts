import type { PinnedDebtRepository } from "../../src/application/ports/pinned_debt_repository.js";
import type { PinnedDebt } from "../../src/domain/pinned_debt.js";

/** Mensajes fijados en memoria. */
export class InMemoryPinnedDebtRepository implements PinnedDebtRepository {
  private readonly pins = new Map<string, PinnedDebt>();

  async find(customerId: string): Promise<PinnedDebt | null> {
    return this.pins.get(customerId) ?? null;
  }

  async save(pinned: PinnedDebt): Promise<void> {
    this.pins.set(pinned.customerId, pinned);
  }

  async remove(customerId: string): Promise<void> {
    this.pins.delete(customerId);
  }

  async listAll(): Promise<PinnedDebt[]> {
    return [...this.pins.values()];
  }
}
