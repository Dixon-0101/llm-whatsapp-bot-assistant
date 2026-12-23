-- Descripción de cada producto, dictada por la dueña (qué es, ingredientes, tamaño…). Sin ella, la asistente no
-- describe el producto: se lo inventaba a partir del nombre (riesgo con ingredientes y alérgenos).

ALTER TABLE products ADD COLUMN description text CHECK (description IS NULL OR length(description) <= 600);
