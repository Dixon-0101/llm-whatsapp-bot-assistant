-- Catálogo de productos con precio en su moneda e inventario, y el detalle de las ventas por producto.

CREATE TABLE products (
    id          uuid        PRIMARY KEY,
    business_id text        NOT NULL,
    name        text        NOT NULL,
    -- Nombre sin mayúsculas, tildes ni espacios de más: "Torta de Chocolate" = "torta de chocolate".
    name_key    text        NOT NULL,
    price_minor bigint      NOT NULL CHECK (price_minor > 0),
    currency    text        NOT NULL CHECK (currency IN ('USD', 'VES', 'EUR')),
    -- Unidades disponibles; NULL = sin control de stock (p. ej. se hace por encargo).
    stock       integer     CHECK (stock >= 0),
    -- false = quitado del catálogo (se conserva por las ventas que lo mencionan).
    active      boolean     NOT NULL DEFAULT true,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT products_business_name_unique UNIQUE (business_id, name_key)
);

-- Cada cambio de stock, con su motivo: sirve de auditoría y evita aplicar dos veces la misma operación.
CREATE TABLE stock_movements (
    id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id  text        NOT NULL,
    product_id   uuid        NOT NULL REFERENCES products (id),
    change       integer     NOT NULL CHECK (change <> 0),
    reason       text        NOT NULL CHECK (reason IN ('restock', 'count', 'sale')),
    operation_id text        NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT stock_movements_operation_unique UNIQUE (business_id, operation_id, product_id)
);

-- Qué productos lleva cada venta (a qué precio se vendieron).
CREATE TABLE sale_items (
    ledger_entry_id  uuid    NOT NULL REFERENCES ledger_entries (id),
    product_id       uuid    NOT NULL REFERENCES products (id),
    quantity         integer NOT NULL CHECK (quantity > 0),
    unit_price_minor bigint  NOT NULL CHECK (unit_price_minor > 0),
    PRIMARY KEY (ledger_entry_id, product_id)
);
