import type { PinnedDebt } from "../../domain/pinned_debt.js";

/** Qué mensaje de deuda está fijado en el chat de cada cliente. */
export interface PinnedDebtRepository {
  find(customerId: string): Promise<PinnedDebt | null>;
  save(pinned: PinnedDebt): Promise<void>;
  remove(customerId: string): Promise<void>;
  listAll(): Promise<PinnedDebt[]>;
}
