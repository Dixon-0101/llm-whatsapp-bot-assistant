-- Historial de mensajes y "línea" (número de WhatsApp del bot) en lo que depende del número.
-- Si el número se banea y el comercio sigue con otro, todo lo atado a la línea vieja se rehace en la nueva.

-- Número del bot por el que la asistente se presentó al cliente (null: aún no se presentó).
ALTER TABLE customers ADD COLUMN introduced_line text;

-- Número del bot en cuyo chat está fijado el saldo.
ALTER TABLE pinned_debts ADD COLUMN line_phone text NOT NULL DEFAULT '';
ALTER TABLE pinned_debts ALTER COLUMN line_phone DROP DEFAULT;

CREATE TABLE messages (
    id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id       text        NOT NULL,
    -- Número del bot que recibió o envió el mensaje.
    line_phone        text        NOT NULL,
    direction         text        NOT NULL CHECK (direction IN ('inbound', 'outbound')),
    chat_jid          text        NOT NULL,
    -- Teléfono de la otra persona, si se conoce (un LID puede no traerlo).
    counterpart_phone text,
    -- Entrante: id de WhatsApp. Saliente: referencia del mensaje enviado.
    external_id       text        NOT NULL,
    body              text        NOT NULL,
    created_at        timestamptz NOT NULL,
    -- El mismo mensaje entrante se atiende una sola vez.
    CONSTRAINT messages_unique_external UNIQUE (business_id, line_phone, direction, external_id)
);

CREATE INDEX messages_business_counterpart_idx ON messages (business_id, counterpart_phone, created_at);

-- Reemplazada por introduced_line: la fecha sola no dice desde qué número se presentó la asistente.
ALTER TABLE customers DROP COLUMN first_contacted_at;
