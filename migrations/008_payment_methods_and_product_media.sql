-- Métodos de pago del comercio (los da Asistente cuando un cliente pregunta cómo pagar) y fotos/videos de productos.

CREATE TABLE payment_methods (
    id          uuid        PRIMARY KEY,
    business_id text        NOT NULL,
    name        text        NOT NULL,
    name_key    text        NOT NULL,
    currency    text        NOT NULL CHECK (currency IN ('USD', 'VES', 'EUR')),
    -- Datos para pagar, como los escribe la dueña (banco, teléfono, cédula, correo…).
    details     text        NOT NULL CHECK (length(details) BETWEEN 1 AND 500),
    active      boolean     NOT NULL DEFAULT true,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (business_id, name_key)
);

-- Los archivos van en la base: pocos y chicos (fotos de hasta 5 MB, videos de hasta 16 MB), y así se respaldan
-- junto con todo lo demás y sobreviven a un cambio de número.
CREATE TABLE product_media (
    id                uuid        PRIMARY KEY,
    business_id       text        NOT NULL,
    product_id        uuid        NOT NULL REFERENCES products (id),
    kind              text        NOT NULL CHECK (kind IN ('image', 'video')),
    mime_type         text        NOT NULL,
    data              bytea       NOT NULL,
    created_at        timestamptz NOT NULL,
    source_message_id text        NOT NULL,
    UNIQUE (business_id, source_message_id)
);

CREATE INDEX product_media_by_product ON product_media (business_id, product_id, created_at);
