-- Métodos de pago por campos (tipo, banco, teléfono, cédula…) en vez de un texto libre: así el código los muestra
-- todos con el mismo formato y sin repetir datos. Los ya cargados quedan como «otro» con su texto en `notes`.

ALTER TABLE payment_methods ADD COLUMN kind text NOT NULL DEFAULT 'other'
    CHECK (kind IN ('pago_movil', 'transfer', 'zelle', 'binance', 'cash', 'other'));
ALTER TABLE payment_methods ADD COLUMN bank text;
ALTER TABLE payment_methods ADD COLUMN bank_code text;
ALTER TABLE payment_methods ADD COLUMN phone text;
ALTER TABLE payment_methods ADD COLUMN id_document text;
ALTER TABLE payment_methods ADD COLUMN account text;
ALTER TABLE payment_methods ADD COLUMN email text;
ALTER TABLE payment_methods ADD COLUMN holder text;

ALTER TABLE payment_methods RENAME COLUMN details TO notes;
ALTER TABLE payment_methods ALTER COLUMN notes DROP NOT NULL;
ALTER TABLE payment_methods DROP CONSTRAINT payment_methods_details_check;
ALTER TABLE payment_methods ADD CONSTRAINT payment_methods_notes_check CHECK (notes IS NULL OR length(notes) <= 500);

-- La clave pasa a ser «tipo/banco». Los viejos (texto libre) quedan con una clave propia; cuando la dueña vuelva a
-- dictar ese método, el nuevo (por campos) reemplaza al viejo del mismo nombre.
UPDATE payment_methods SET name_key = 'other/' || id WHERE kind = 'other';
