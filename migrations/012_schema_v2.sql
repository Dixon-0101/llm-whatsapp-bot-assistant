-- Modelo de datos v2 (docs/modelo_datos.md). Transforma los datos de las migraciones 001-011 sin perder nada:
--   * Catálogos como tablas con FK (moneda, banco, tipos de movimiento, motivos de stock, ...).
--   * PK numérica autoincrementable y un uuid único (el id que usa la aplicación) en cada tabla.
--   * Tablas en singular, active/deleted_at en todas salvo el historial de mensajes.
--   * Persona separada de su relación con cada comercio (una persona puede ser cliente de varios).
--   * Nada duplicado: lo que viene por una FK no se repite (única excepción: ledger_entry.business_id).
--   * Fotos y videos fuera de la base (volumen de Docker).
--   * Precio al mayor, descuentos y anulación de ventas.
-- Sin vistas, funciones, procedimientos ni triggers: la lógica vive en la aplicación.

-- La tabla vieja de medios tiene el mismo nombre que la nueva: se aparta hasta copiar sus datos.
ALTER TABLE product_media RENAME TO product_media_old;
ALTER TABLE product_media_old RENAME CONSTRAINT product_media_pkey TO product_media_old_pkey;

-- ─── Catálogos ──────────────────────────────────────────────────────────────────────────────────────────────────
-- Solo el código: los nombres y textos en español viven en la configuración de la aplicación.

CREATE TABLE currency (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    code       text        NOT NULL UNIQUE
);
INSERT INTO currency (code) VALUES ('USD'), ('VES'), ('EUR');

CREATE TABLE ledger_entry_kind (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    code       text        NOT NULL UNIQUE
);
INSERT INTO ledger_entry_kind (code) VALUES
    ('sale'), ('payment'), ('payment_reversal'), ('payment_restoration'), ('discount'), ('sale_cancellation');

CREATE TABLE stock_movement_reason (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    code       text        NOT NULL UNIQUE
);
INSERT INTO stock_movement_reason (code) VALUES ('restock'), ('count'), ('sale'), ('cancellation');

CREATE TABLE payment_method_kind (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    code       text        NOT NULL UNIQUE
);
INSERT INTO payment_method_kind (code) VALUES ('pago_movil'), ('transfer'), ('zelle'), ('binance'), ('cash'), ('other');

CREATE TABLE payment_evidence (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    code       text        NOT NULL UNIQUE
);
INSERT INTO payment_evidence (code) VALUES ('receipt'), ('customer_word');

CREATE TABLE reminder_requester (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    code       text        NOT NULL UNIQUE
);
INSERT INTO reminder_requester (code) VALUES ('customer'), ('owner');

CREATE TABLE message_direction (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    code       text        NOT NULL UNIQUE
);
INSERT INTO message_direction (code) VALUES ('inbound'), ('outbound');

-- Bancos de Venezuela (lista de referencia). Única fuente: la aplicación los lee de aquí al arrancar.
CREATE TABLE bank (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    code       text        NOT NULL UNIQUE CHECK (code ~ '^\d{4}$'),
    name       text        NOT NULL
);
INSERT INTO bank (code, name) VALUES
    ('0102', 'Venezuela'), ('0104', 'Venezolano de Crédito'), ('0105', 'Mercantil'), ('0108', 'Provincial'),
    ('0114', 'Bancaribe'), ('0115', 'Exterior'), ('0128', 'Caroní'), ('0134', 'Banesco'), ('0137', 'Sofitasa'),
    ('0138', 'Plaza'), ('0146', 'Bangente'), ('0151', 'Fondo Común'), ('0156', '100% Banco'), ('0157', 'DelSur'),
    ('0163', 'Banco del Tesoro'), ('0168', 'Bancrecer'), ('0169', 'R4'), ('0171', 'Activo'), ('0172', 'Bancamiga'),
    ('0173', 'BID'), ('0174', 'Banplus'), ('0175', 'Banco Digital de los Trabajadores'), ('0177', 'Banfanb'),
    ('0178', 'N58'), ('0191', 'BNC');

-- Otras formas en que la dueña puede nombrar un banco. La aplicación las normaliza al compararlas.
CREATE TABLE bank_alias (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    bank_id    bigint      NOT NULL REFERENCES bank (id),
    alias      text        NOT NULL UNIQUE
);
INSERT INTO bank_alias (bank_id, alias)
SELECT b.id, a.alias
FROM (VALUES
    ('0102', 'Banco de Venezuela'), ('0102', 'BDV'), ('0104', 'Banco Venezolano de Crédito'), ('0104', 'BVC'),
    ('0105', 'Banco Mercantil'), ('0108', 'BBVA Provincial'), ('0108', 'BBVA'), ('0115', 'Banco Exterior'),
    ('0128', 'Banco Caroní'), ('0137', 'Banco Sofitasa'), ('0138', 'Banco Plaza'), ('0151', 'Banco Fondo Común'),
    ('0151', 'BFC'), ('0156', '100 Banco'), ('0156', 'Cien por ciento Banco'), ('0157', 'Del Sur'),
    ('0157', 'DelSur Banco Universal'), ('0163', 'Tesoro'), ('0163', 'Del Tesoro'), ('0169', 'R4 Banco Microfinanciero'),
    ('0171', 'Banco Activo'), ('0172', 'Bancamiga Banco Universal'), ('0173', 'Banco Internacional de Desarrollo'),
    ('0173', 'Internacional de Desarrollo'), ('0175', 'Digital de los Trabajadores'), ('0175', 'BDT'),
    ('0175', 'Bicentenario'), ('0178', 'N58 Banco Digital'), ('0191', 'Banco Nacional de Crédito'),
    ('0191', 'Nacional de Crédito')
) AS a (code, alias)
JOIN bank b ON b.code = a.code;

-- ─── Comercio, líneas y personas ────────────────────────────────────────────────────────────────────────────────

-- El nombre, la asistente y la zona horaria siguen en el .env de cada comercio.
CREATE TABLE business (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    code       text        NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO business (code)
SELECT business_id FROM customers
UNION SELECT business_id FROM ledger_entries
UNION SELECT business_id FROM messages
UNION SELECT business_id FROM products
UNION SELECT business_id FROM payment_methods
UNION SELECT business_id FROM reminders
UNION SELECT business_id FROM pinned_debts;

-- Cada número que ha tenido el bot de un comercio.
CREATE TABLE bot_line (
    id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid          uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active        boolean     NOT NULL DEFAULT true,
    deleted_at    timestamptz,
    business_id   bigint      NOT NULL REFERENCES business (id),
    phone         text        NOT NULL UNIQUE,
    first_seen_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO bot_line (business_id, phone, first_seen_at)
SELECT b.id, l.phone, min(l.seen_at)
FROM (
    SELECT business_id, line_phone AS phone, created_at AS seen_at FROM messages
    UNION ALL SELECT business_id, line_phone, pinned_at FROM pinned_debts
    UNION ALL SELECT business_id, introduced_line, created_at FROM customers WHERE introduced_line IS NOT NULL
) l
JOIN business b ON b.code = l.business_id
GROUP BY b.id, l.phone;

-- Una persona (por su teléfono). Puede ser cliente de varios comercios, o no ser cliente de ninguno.
CREATE TABLE person (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid       uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active     boolean     NOT NULL DEFAULT true,
    deleted_at timestamptz,
    phone      text        UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO person (phone, created_at)
SELECT p.phone, min(p.seen_at)
FROM (
    SELECT phone, created_at AS seen_at FROM customers
    UNION ALL SELECT counterpart_phone, created_at FROM messages WHERE counterpart_phone IS NOT NULL
    UNION ALL SELECT split_part(chat_jid, '@', 1), created_at FROM reminders WHERE chat_jid LIKE '%@s.whatsapp.net'
) p
GROUP BY p.phone;

-- La relación de una persona con un comercio: su apodo ahí y su cuenta.
CREATE TABLE customer (
    id                 bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid               uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active             boolean     NOT NULL DEFAULT true,
    deleted_at         timestamptz,
    business_id        bigint      NOT NULL REFERENCES business (id),
    person_id          bigint      NOT NULL REFERENCES person (id),
    nickname           text        NOT NULL,
    -- La calcula la aplicación (minúsculas, sin tildes): «María» y «maria» son el mismo apodo.
    nickname_key       text        NOT NULL,
    -- Línea desde la que el bot se presentó a este cliente.
    introduced_line_id bigint      REFERENCES bot_line (id),
    created_at         timestamptz NOT NULL DEFAULT now(),
    -- Destino de la FK compuesta de ledger_entry.
    CONSTRAINT customer_id_business_unique UNIQUE (id, business_id)
);
CREATE UNIQUE INDEX customer_business_person_unique ON customer (business_id, person_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX customer_business_nickname_unique ON customer (business_id, nickname_key) WHERE deleted_at IS NULL;
INSERT INTO customer (uuid, business_id, person_id, nickname, nickname_key, introduced_line_id, created_at)
SELECT c.id, b.id, p.id, c.nickname, c.nickname_key, l.id, c.created_at
FROM customers c
JOIN business b ON b.code = c.business_id
JOIN person p ON p.phone = c.phone
LEFT JOIN bot_line l ON l.phone = c.introduced_line;

-- ─── Cuentas ────────────────────────────────────────────────────────────────────────────────────────────────────

CREATE TABLE ledger_entry (
    id                  bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid                uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active              boolean     NOT NULL DEFAULT true,
    deleted_at          timestamptz,
    -- Única repetición aceptada: la necesita la referencia de pago única por comercio. La FK compuesta impide que
    -- no coincida con el comercio del cliente.
    business_id         bigint      NOT NULL REFERENCES business (id),
    customer_id         bigint      NOT NULL,
    kind_id             bigint      NOT NULL REFERENCES ledger_entry_kind (id),
    -- En una venta por productos lo calcula la aplicación (suma de sus sale_item) en la misma transacción.
    amount_minor        bigint      NOT NULL CHECK (amount_minor > 0),
    currency_id         bigint      NOT NULL REFERENCES currency (id),
    -- Solo lo que no se deriva de otro dato (en una venta por productos, el detalle sale de sale_item).
    note                text,
    created_at          timestamptz NOT NULL,
    -- Operación que lo originó (mensaje de la dueña o del cliente): no se registra dos veces.
    source_operation_id text        NOT NULL,
    -- Referencia bancaria, solo en pagos. Las anulaciones y restauraciones llegan al pago por target_entry_id.
    payment_reference   text,
    payment_evidence_id bigint      REFERENCES payment_evidence (id),
    confirmed_at        timestamptz,
    -- El movimiento afectado: el pago que anula o restaura, o la venta que anula.
    target_entry_id     bigint      REFERENCES ledger_entry (id),
    CONSTRAINT ledger_entry_customer_business_fk
        FOREIGN KEY (customer_id, business_id) REFERENCES customer (id, business_id),
    CONSTRAINT ledger_entry_source_unique UNIQUE (business_id, source_operation_id),
    CONSTRAINT ledger_entry_reference_unique UNIQUE (business_id, payment_reference),
    -- Un pago se anula una vez y se restaura una vez; una venta se anula una vez.
    CONSTRAINT ledger_entry_target_unique UNIQUE (target_entry_id, kind_id)
);
CREATE INDEX ledger_entry_customer_idx ON ledger_entry (customer_id, created_at);

-- Pagos y ventas primero (son el destino de anulaciones y restauraciones).
INSERT INTO ledger_entry (uuid, business_id, customer_id, kind_id, amount_minor, currency_id, note, created_at,
                          source_operation_id, payment_reference, payment_evidence_id, confirmed_at)
SELECT e.id, b.id, c.id, k.id, e.amount_minor, cur.id,
       -- Ventas por productos: el detalle («2 × Cuadernos») ya está en sale_item; se conserva lo que venga después.
       CASE WHEN NOT EXISTS (SELECT 1 FROM sale_items s WHERE s.ledger_entry_id = e.id) THEN e.description
            WHEN position(' · ' IN e.description) > 0
            THEN substring(e.description FROM position(' · ' IN e.description) + 3) END,
       e.created_at, e.source_message_id, e.payment_reference, ev.id, e.confirmed_at
FROM ledger_entries e
JOIN business b ON b.code = e.business_id
JOIN customer c ON c.uuid = e.customer_id
JOIN ledger_entry_kind k ON k.code = e.kind
JOIN currency cur ON cur.code = e.currency
LEFT JOIN payment_evidence ev ON ev.code = e.payment_evidence
WHERE e.kind IN ('sale', 'payment');

INSERT INTO ledger_entry (uuid, business_id, customer_id, kind_id, amount_minor, currency_id, note, created_at,
                          source_operation_id, target_entry_id)
SELECT e.id, b.id, c.id, k.id, e.amount_minor, cur.id, e.description, e.created_at, e.source_message_id, target.id
FROM ledger_entries e
JOIN business b ON b.code = e.business_id
JOIN customer c ON c.uuid = e.customer_id
JOIN ledger_entry_kind k ON k.code = e.kind
JOIN currency cur ON cur.code = e.currency
JOIN ledger_entry target ON target.business_id = b.id AND target.payment_reference = e.payment_reference
WHERE e.kind IN ('payment_reversal', 'payment_restoration');

-- Productos vendidos en una venta por productos. unit_price_minor y wholesale son hechos de ese día (el precio de
-- lista puede cambiar después).
CREATE TABLE sale_item (
    id               bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid             uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active           boolean     NOT NULL DEFAULT true,
    deleted_at       timestamptz,
    ledger_entry_id  bigint      NOT NULL REFERENCES ledger_entry (id),
    product_id       bigint      NOT NULL,
    quantity         integer     NOT NULL CHECK (quantity > 0),
    unit_price_minor bigint      NOT NULL CHECK (unit_price_minor > 0),
    wholesale        boolean     NOT NULL DEFAULT false,
    CONSTRAINT sale_item_product_unique UNIQUE (ledger_entry_id, product_id)
);

CREATE TABLE pinned_debt (
    id                    bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid                  uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active                boolean     NOT NULL DEFAULT true,
    deleted_at            timestamptz,
    customer_id           bigint      NOT NULL REFERENCES customer (id),
    line_id               bigint      NOT NULL REFERENCES bot_line (id),
    -- Referencia propia al mensaje de WhatsApp: limpiar el historial no rompe el desfijado.
    message_ref           text        NOT NULL,
    statement_fingerprint text        NOT NULL,
    pinned_at             timestamptz NOT NULL
);
CREATE UNIQUE INDEX pinned_debt_customer_unique ON pinned_debt (customer_id) WHERE deleted_at IS NULL;
INSERT INTO pinned_debt (customer_id, line_id, message_ref, statement_fingerprint, pinned_at)
SELECT c.id, l.id, d.message_ref, d.statement_fingerprint, d.pinned_at
FROM pinned_debts d
JOIN customer c ON c.uuid = d.customer_id
JOIN bot_line l ON l.phone = d.line_phone;

-- ─── Catálogo de productos ──────────────────────────────────────────────────────────────────────────────────────

CREATE TABLE product (
    id                     bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid                   uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    -- false = quitado del catálogo (se conserva por las ventas que lo usan).
    active                 boolean     NOT NULL DEFAULT true,
    deleted_at             timestamptz,
    business_id            bigint      NOT NULL REFERENCES business (id),
    name                   text        NOT NULL,
    -- La calcula la aplicación (minúsculas, sin tildes).
    name_key               text        NOT NULL,
    price_minor            bigint      NOT NULL CHECK (price_minor > 0),
    -- El precio al mayor usa la misma moneda.
    currency_id            bigint      NOT NULL REFERENCES currency (id),
    -- null = sin control de stock. Lo recalcula la aplicación en la misma transacción de cada stock_movement.
    stock                  integer     CHECK (stock >= 0),
    description            text        CHECK (description IS NULL OR length(description) <= 600),
    wholesale_price_minor  bigint      CHECK (wholesale_price_minor > 0),
    wholesale_min_quantity integer     CHECK (wholesale_min_quantity >= 2),
    updated_at             timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT product_wholesale_complete CHECK ((wholesale_price_minor IS NULL) = (wholesale_min_quantity IS NULL))
);
CREATE UNIQUE INDEX product_business_name_unique ON product (business_id, name_key) WHERE deleted_at IS NULL;
INSERT INTO product (uuid, active, business_id, name, name_key, price_minor, currency_id, stock, description, updated_at)
SELECT p.id, p.active, b.id, p.name, p.name_key, p.price_minor, cur.id, p.stock, p.description, p.updated_at
FROM products p
JOIN business b ON b.code = p.business_id
JOIN currency cur ON cur.code = p.currency;

ALTER TABLE sale_item ADD CONSTRAINT sale_item_product_fk FOREIGN KEY (product_id) REFERENCES product (id);
INSERT INTO sale_item (ledger_entry_id, product_id, quantity, unit_price_minor)
SELECT e.id, p.id, s.quantity, s.unit_price_minor
FROM sale_items s
JOIN ledger_entry e ON e.uuid = s.ledger_entry_id
JOIN product p ON p.uuid = s.product_id;

CREATE TABLE stock_movement (
    id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid         uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active       boolean     NOT NULL DEFAULT true,
    deleted_at   timestamptz,
    product_id   bigint      NOT NULL REFERENCES product (id),
    change       integer     NOT NULL CHECK (change <> 0),
    reason_id    bigint      NOT NULL REFERENCES stock_movement_reason (id),
    -- La misma operación no mueve dos veces el stock de un producto.
    operation_id text        NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT stock_movement_operation_unique UNIQUE (product_id, operation_id)
);
INSERT INTO stock_movement (uuid, product_id, change, reason_id, operation_id, created_at)
SELECT m.id, p.id, m.change, r.id, m.operation_id, m.created_at
FROM stock_movements m
JOIN product p ON p.uuid = m.product_id
JOIN stock_movement_reason r ON r.code = m.reason;

-- El archivo vive en el volumen de medios, con el uuid como nombre. Foto o video se deduce del tipo MIME.
CREATE TABLE product_media (
    id                  bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid                uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active              boolean     NOT NULL DEFAULT true,
    deleted_at          timestamptz,
    product_id          bigint      NOT NULL REFERENCES product (id),
    mime_type           text        NOT NULL,
    created_at          timestamptz NOT NULL,
    source_operation_id text        NOT NULL,
    CONSTRAINT product_media_source_unique UNIQUE (product_id, source_operation_id)
);
CREATE INDEX product_media_product_idx ON product_media (product_id, created_at);

-- Temporal: los archivos que todavía están en la base. La aplicación los escribe en el volumen al arrancar y borra
-- cada fila. Una migración posterior elimina la tabla.
CREATE TABLE pending_media_file (
    product_media_id bigint PRIMARY KEY REFERENCES product_media (id),
    data             bytea  NOT NULL
);
INSERT INTO product_media (uuid, product_id, mime_type, created_at, source_operation_id)
SELECT m.id, p.id, m.mime_type, m.created_at, m.source_message_id
FROM product_media_old m
JOIN product p ON p.uuid = m.product_id;
INSERT INTO pending_media_file (product_media_id, data)
SELECT n.id, m.data
FROM product_media_old m
JOIN product_media n ON n.uuid = m.id;

-- ─── Pagos y avisos ─────────────────────────────────────────────────────────────────────────────────────────────

CREATE TABLE payment_method (
    id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid        uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active      boolean     NOT NULL DEFAULT true,
    deleted_at  timestamptz,
    business_id bigint      NOT NULL REFERENCES business (id),
    kind_id     bigint      NOT NULL REFERENCES payment_method_kind (id),
    currency_id bigint      NOT NULL REFERENCES currency (id),
    -- Pago Móvil y transferencia: el banco. Su nombre y código están en bank.
    bank_id     bigint      REFERENCES bank (id),
    phone       text,
    id_document text,
    account     text,
    email       text,
    holder      text,
    -- Solo en el tipo «otro»: cómo se llama (los demás se nombran con su tipo y banco).
    label       text,
    notes       text        CHECK (notes IS NULL OR length(notes) <= 500),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
-- Uno por tipo y banco (o por nombre, en «otro»).
CREATE UNIQUE INDEX payment_method_unique ON payment_method (business_id, kind_id, bank_id, label) NULLS NOT DISTINCT
    WHERE deleted_at IS NULL;
INSERT INTO payment_method (uuid, active, business_id, kind_id, currency_id, bank_id, phone, id_document, account,
                            email, holder, label, notes, updated_at)
SELECT m.id, m.active, b.id, k.id, cur.id, bank.id, m.phone, m.id_document, m.account, m.email, m.holder,
       CASE WHEN m.kind = 'other' THEN m.name END, m.notes, m.updated_at
FROM payment_methods m
JOIN business b ON b.code = m.business_id
JOIN payment_method_kind k ON k.code = m.kind
JOIN currency cur ON cur.code = m.currency
LEFT JOIN bank ON bank.code = m.bank_code;

CREATE TABLE reminder (
    id                  bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid                uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    active              boolean     NOT NULL DEFAULT true,
    deleted_at          timestamptz,
    business_id         bigint      NOT NULL REFERENCES business (id),
    -- Cliente o la dueña. Si es sobre la deuda, el saldo es el del cliente (business_id, recipient_person_id).
    recipient_person_id bigint      NOT NULL REFERENCES person (id),
    due_at              timestamptz NOT NULL,
    topic               text        NOT NULL CHECK (length(topic) BETWEEN 1 AND 300),
    about_debt          boolean     NOT NULL DEFAULT false,
    requester_id        bigint      NOT NULL REFERENCES reminder_requester (id),
    created_at          timestamptz NOT NULL,
    sent_at             timestamptz,
    cancelled_at        timestamptz,
    source_operation_id text        NOT NULL,
    CONSTRAINT reminder_source_unique UNIQUE (business_id, source_operation_id)
);
CREATE INDEX reminder_due_idx ON reminder (business_id, due_at);
INSERT INTO reminder (uuid, business_id, recipient_person_id, due_at, topic, about_debt, requester_id, created_at,
                      sent_at, cancelled_at, source_operation_id)
SELECT r.id, b.id, p.id, r.due_at, r.topic, r.about_debt, q.id, r.created_at, r.sent_at, r.cancelled_at,
       r.source_operation_id
FROM reminders r
JOIN business b ON b.code = r.business_id
JOIN person p ON p.phone = split_part(r.chat_jid, '@', 1)
JOIN reminder_requester q ON q.code = r.requested_by;

-- ─── Historial ──────────────────────────────────────────────────────────────────────────────────────────────────

-- Sin active ni deleted_at: es un registro de lo que pasó.
CREATE TABLE message (
    id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uuid         uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    -- El comercio viene de la línea.
    line_id      bigint      NOT NULL REFERENCES bot_line (id),
    direction_id bigint      NOT NULL REFERENCES message_direction (id),
    -- La otra parte, si se conoce su teléfono (WhatsApp a veces solo da el identificador del chat).
    person_id    bigint      REFERENCES person (id),
    chat_jid     text        NOT NULL,
    external_id  text        NOT NULL,
    body         text        NOT NULL,
    media_count  integer     NOT NULL DEFAULT 0 CHECK (media_count >= 0),
    created_at   timestamptz NOT NULL,
    CONSTRAINT message_external_unique UNIQUE (line_id, direction_id, external_id)
);
CREATE INDEX message_chat_idx ON message (chat_jid, created_at);
CREATE INDEX message_person_idx ON message (person_id, created_at);
INSERT INTO message (uuid, line_id, direction_id, person_id, chat_jid, external_id, body, media_count, created_at)
SELECT m.id, l.id, d.id, p.id, m.chat_jid, m.external_id, m.body, m.media_count, m.created_at
FROM messages m
JOIN bot_line l ON l.phone = m.line_phone
JOIN message_direction d ON d.code = m.direction
LEFT JOIN person p ON p.phone = m.counterpart_phone
ORDER BY m.created_at;
-- Las respuestas a un chat identificado por LID no traían teléfono: la persona es la de los mensajes que llegaron de
-- ese mismo chat.
UPDATE message m SET person_id = known.person_id
FROM (SELECT chat_jid, min(person_id) AS person_id FROM message WHERE person_id IS NOT NULL
      GROUP BY chat_jid HAVING count(DISTINCT person_id) = 1) known
WHERE m.person_id IS NULL AND m.chat_jid = known.chat_jid;

-- ─── Fin: fuera las tablas viejas ───────────────────────────────────────────────────────────────────────────────

DROP TABLE sale_items, stock_movements, product_media_old, pinned_debts, reminders, ledger_entries, payment_methods,
    products, customers, messages;
