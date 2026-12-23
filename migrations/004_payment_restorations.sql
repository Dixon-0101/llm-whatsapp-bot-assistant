-- Restaurar un pago anulado por error: otro movimiento enlazado por la misma referencia (no se borra nada).

ALTER TABLE ledger_entries DROP CONSTRAINT ledger_entries_kind_check;
ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_kind_check
    CHECK (kind IN ('sale', 'payment', 'payment_reversal', 'payment_restoration'));

-- Una sola restauración por referencia (igual que una sola anulación).
CREATE UNIQUE INDEX ledger_entries_restoration_reference_unique
    ON ledger_entries (business_id, payment_reference) WHERE kind = 'payment_restoration';
