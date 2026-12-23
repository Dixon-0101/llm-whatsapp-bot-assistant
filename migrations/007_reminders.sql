-- Avisos programados: un cliente pide «avísame mañana temprano» o la dueña indica «avísale a María el lunes».
-- Se guardan en la base para que sobrevivan reinicios; un proceso los envía a su hora.

CREATE TABLE reminders (
    id                  uuid        PRIMARY KEY,
    business_id         text        NOT NULL,
    -- Chat al que se envía (el teléfono del cliente o de la dueña).
    chat_jid            text        NOT NULL,
    -- Cliente al que se le avisa (NULL: la dueña, o alguien sin registrar).
    customer_id         uuid        REFERENCES customers (id),
    due_at              timestamptz NOT NULL,
    topic               text        NOT NULL CHECK (length(topic) BETWEEN 1 AND 300),
    -- Si es sobre su deuda: se le muestra el saldo, y si ya pagó, no se envía.
    about_debt          boolean     NOT NULL DEFAULT false,
    requested_by        text        NOT NULL CHECK (requested_by IN ('customer', 'owner')),
    created_at          timestamptz NOT NULL,
    sent_at             timestamptz,
    cancelled_at        timestamptz,
    source_operation_id text        NOT NULL,
    UNIQUE (business_id, source_operation_id)
);

CREATE INDEX reminders_pending ON reminders (business_id, due_at) WHERE sent_at IS NULL AND cancelled_at IS NULL;
