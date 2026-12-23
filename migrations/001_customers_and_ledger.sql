-- Clientes, movimientos (ventas y abonos) y mensajes de deuda fijados.
-- Una sola base para todos los comercios: cada fila lleva su business_id.

CREATE TABLE customers (
    id                 uuid        PRIMARY KEY,
    business_id        text        NOT NULL,
    nickname           text        NOT NULL,
    -- Apodo sin mayúsculas ni tildes: "María" y "maria" son el mismo cliente.
    nickname_key       text        NOT NULL,
    phone              text        NOT NULL,
    first_contacted_at timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT customers_business_nickname_unique UNIQUE (business_id, nickname_key),
    CONSTRAINT customers_business_phone_unique UNIQUE (business_id, phone)
);

CREATE TABLE ledger_entries (
    id                uuid        PRIMARY KEY,
    business_id       text        NOT NULL,
    customer_id       uuid        NOT NULL REFERENCES customers (id),
    kind              text        NOT NULL CHECK (kind IN ('sale', 'payment')),
    amount_minor      bigint      NOT NULL CHECK (amount_minor > 0),
    currency          text        NOT NULL CHECK (currency IN ('USD', 'VES', 'EUR')),
    description       text,
    created_at        timestamptz NOT NULL,
    -- El mismo mensaje de la dueña nunca registra dos movimientos.
    source_message_id text        NOT NULL,
    CONSTRAINT ledger_entries_business_source_unique UNIQUE (business_id, source_message_id)
);

CREATE INDEX ledger_entries_business_customer_idx ON ledger_entries (business_id, customer_id);

CREATE TABLE pinned_debts (
    customer_id           uuid        PRIMARY KEY REFERENCES customers (id),
    business_id           text        NOT NULL,
    message_ref           text        NOT NULL,
    statement_fingerprint text        NOT NULL,
    pinned_at             timestamptz NOT NULL
);

CREATE INDEX pinned_debts_business_idx ON pinned_debts (business_id);
