-- Los envíos de fotos/videos quedan en el historial (registro de lo enviado), pero no se le muestran al modelo
-- como mensajes de la asistente: imitaba su pie («📸 Cuaderno · 1,50 euros») y creía haber enviado fotos.

ALTER TABLE messages ADD COLUMN media_count integer NOT NULL DEFAULT 0 CHECK (media_count >= 0);

-- Los ya enviados (antes de esta columna) se reconocen por el pie con que salen.
UPDATE messages SET media_count = 1 WHERE direction = 'outbound' AND body LIKE '📸 %';
