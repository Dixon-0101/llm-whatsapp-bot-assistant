-- Las fotos que vivían en la base ya están en el volumen (verificado en producción: la tabla quedó vacía y
-- /app/media tiene los archivos). La tabla y el exportador que la drenaba al arrancar ya no hacen falta.

DROP TABLE pending_media_file;
