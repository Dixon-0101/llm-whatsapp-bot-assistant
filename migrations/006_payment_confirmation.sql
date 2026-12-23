-- Pagos que anota un cliente (con comprobante o por su palabra): cuentan desde ya, y la dueña confirma los que
-- le llegaron (o anula los que no). Los que anota la dueña no llevan origen y no hace falta confirmarlos.

ALTER TABLE ledger_entries ADD COLUMN payment_evidence text
    CHECK (payment_evidence IN ('receipt', 'customer_word'));
ALTER TABLE ledger_entries ADD COLUMN confirmed_at timestamptz;

-- La lista «por confirmar» de cada comercio.
CREATE INDEX ledger_entries_unconfirmed
    ON ledger_entries (business_id, created_at)
    WHERE kind = 'payment' AND payment_evidence IS NOT NULL AND confirmed_at IS NULL;
