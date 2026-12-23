import { randomUUID } from "node:crypto";
import type { Currency } from "../../domain/currency.js";
import { DebtStatement } from "../../domain/debt_statement.js";
import { LedgerEntry } from "../../domain/ledger_entry.js";
import { LedgerEntryKind } from "../../domain/ledger_entry_kind.js";
import type { Money } from "../../domain/money.js";
import { DuplicatePaymentReference } from "../errors/duplicate_payment_reference.js";
import type { EventBus } from "../events/event_bus.js";
import { EventName } from "../events/event_name.js";
import type { CurrencyConversion } from "../ports/currency_conversion.js";
import type { CurrencyConverter } from "../rates/currency_converter.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import type { AppliedPayment } from "./applied_payment.js";
import type { PaymentRequest } from "./payment_request.js";

const NOTE_SEPARATOR = " · ";

export interface PaymentApplierDeps {
  readonly ledger: LedgerRepository;
  readonly converter: CurrencyConverter;
  readonly events: EventBus;
  readonly now: () => Date;
  readonly newId?: () => string;
}

/**
 * Registra un pago con la regla del comercio (decidida el 22-nov-2026): si el cliente debe en la moneda del
 * pago, se descuenta tal cual; si no (p. ej. debe dólares y paga en bolívares), se convierte a la moneda que
 * debe con la tasa BCV vigente EL DÍA DEL PAGO. Si no debe nada, queda como saldo a favor en su moneda.
 */
export class PaymentApplier {
  constructor(private readonly deps: PaymentApplierDeps) {}

  async apply(request: PaymentRequest): Promise<AppliedPayment> {
    await this.assertNewReference(request);
    const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(request.customer.id));
    const target = targetCurrency(statement, request.paid.currency);
    const conversion = await this.convert(request, target);
    const recorded = conversion?.converted ?? request.paid;
    const isNew = await this.deps.ledger.record(new LedgerEntry({
      id: (this.deps.newId ?? randomUUID)(),
      customerId: request.customer.id,
      kind: LedgerEntryKind.PAYMENT,
      amount: recorded,
      note: describe(request, conversion),
      createdAt: this.deps.now(),
      sourceMessageId: request.operationId,
      paymentReference: request.reference?.value ?? null,
      paymentEvidence: request.evidence ?? null,
    }));
    if (isNew) {
      await this.deps.events.publish(EventName.DEBT_CHANGED, { customerId: request.customer.id });
    }
    return { paid: request.paid, recorded, conversion, isNew };
  }

  private async assertNewReference(request: PaymentRequest): Promise<void> {
    const reference = request.reference?.value;
    if (reference && (await this.deps.ledger.findPaymentByReference(reference))) {
      throw new DuplicatePaymentReference(reference);
    }
  }

  // Un pago muy chico puede dar 0,00 al convertir: entonces se guarda en su moneda original (nunca un abono de 0).
  private async convert(request: PaymentRequest, target: Currency): Promise<CurrencyConversion | null> {
    if (target === request.paid.currency) {
      return null;
    }
    const conversion = await this.deps.converter.convert(request.paid, target, request.paidOn ?? undefined);
    return conversion.converted.isZero() ? null : conversion;
  }
}

/** La moneda en que se descuenta: la del pago si la debe; si no, la primera que deba (USD, EUR, VES). */
function targetCurrency(statement: DebtStatement, paid: Currency): Currency {
  const owed = statement.nonZeroBalances.filter((money) => money.minorUnits > 0).map((money) => money.currency);
  return owed.includes(paid) ? paid : (owed[0] ?? paid);
}

// Queda en el historial cómo se calculó: monto original, tasa, fecha valor y referencia.
function describe(request: PaymentRequest, conversion: CurrencyConversion | null): string | null {
  const parts = [
    conversion ? `${original(request.paid)} a tasa BCV ${machineRates(conversion)} (${conversion.valueDate})` : null,
    request.reference ? `ref ${request.reference.value}` : null,
    request.note,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(NOTE_SEPARATOR) : null;
}

function machineRates(conversion: CurrencyConversion): string {
  return conversion.rates.map((rate) => `${rate.currency} ${rate.toText()}`).join(", ");
}

function original(money: Money): string {
  return `${money.toDecimalText()} ${money.currency}`;
}
