-- Pagos con comprobante: referencia única por comercio y anulación de pagos (sin borrar nada).

ALTER TABLE ledger_entries DROP CONSTRAINT ledger_entries_kind_check;
ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_kind_check
    CHECK (kind IN ('sale', 'payment', 'payment_reversal'));

-- Referencia bancaria del pago (Pago Móvil, transferencia…). La anulación la repite para enlazarse.
ALTER TABLE ledger_entries ADD COLUMN payment_reference text;

-- El mismo comprobante no se registra dos veces, ni se anula dos veces.
CREATE UNIQUE INDEX ledger_entries_payment_reference_unique
    ON ledger_entries (business_id, payment_reference) WHERE kind = 'payment' AND payment_reference IS NOT NULL;
CREATE UNIQUE INDEX ledger_entries_reversal_reference_unique
    ON ledger_entries (business_id, payment_reference) WHERE kind = 'payment_reversal';
