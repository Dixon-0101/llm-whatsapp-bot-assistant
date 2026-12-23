import type { Customer } from "../../domain/customer.js";
import type { Money } from "../../domain/money.js";
import type { PaymentEvidence } from "../../domain/payment_evidence.js";
import type { PaymentReference } from "../../domain/payment_reference.js";

/** Un pago a registrar, venga de un comprobante o de la dueña. */
export interface PaymentRequest {
  readonly customer: Customer;
  readonly paid: Money;
  // Fecha del pago (AAAA-MM-DD) para la tasa; null = hoy.
  readonly paidOn: string | null;
  readonly reference: PaymentReference | null;
  readonly note: string | null;
  readonly operationId: string;
  // Solo si lo anota el cliente: queda por confirmar. Sin esto (la dueña), ya está confirmado.
  readonly evidence?: PaymentEvidence | null;
}
