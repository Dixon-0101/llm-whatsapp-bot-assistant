import { Currency } from "./currency.js";
import type { LedgerEntry } from "./ledger_entry.js";
import { LedgerEntryKind } from "./ledger_entry_kind.js";
import { Money } from "./money.js";

const CURRENCY_ORDER: readonly Currency[] = [Currency.USD, Currency.EUR, Currency.VES];

/**
 * Saldo de un cliente por moneda: ventas menos abonos. Las monedas no se mezclan.
 * Un saldo negativo es dinero a favor del cliente.
 */
export class DebtStatement {
  private constructor(private readonly balances: ReadonlyMap<Currency, Money>) {}

  static fromEntries(entries: readonly LedgerEntry[]): DebtStatement {
    const balances = new Map<Currency, Money>();
    for (const entry of entries) {
      const current = balances.get(entry.amount.currency) ?? Money.zero(entry.amount.currency);
      balances.set(entry.amount.currency, applyEntry(current, entry));
    }
    return new DebtStatement(balances);
  }

  /** Saldos distintos de cero, en orden estable (USD, EUR, VES). */
  get nonZeroBalances(): Money[] {
    return CURRENCY_ORDER
      .map((currency) => this.balances.get(currency))
      .filter((money): money is Money => money !== undefined && !money.isZero());
  }

  get isSettled(): boolean {
    return this.nonZeroBalances.length === 0;
  }

  /** Huella del saldo: si no cambia, no hace falta volver a enviar ni fijar el mensaje. */
  get fingerprint(): string {
    return this.nonZeroBalances.map((money) => `${money.currency}:${money.minorUnits}`).join("|");
  }
}

const REDUCES_DEBT: ReadonlySet<LedgerEntryKind> = new Set([
  LedgerEntryKind.PAYMENT, LedgerEntryKind.PAYMENT_RESTORATION, LedgerEntryKind.DISCOUNT, LedgerEntryKind.SALE_CANCELLATION,
]);

// Las ventas y las anulaciones suben la deuda; los pagos y las restauraciones la bajan.
function applyEntry(balance: Money, entry: LedgerEntry): Money {
  return REDUCES_DEBT.has(entry.kind) ? balance.subtract(entry.amount) : balance.add(entry.amount);
}
