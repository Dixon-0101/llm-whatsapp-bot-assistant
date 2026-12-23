/** Imágenes que llegan por WhatsApp (p. ej. comprobantes de pago). */

// Un comprobante pesa unos cientos de KB; más de esto no es una captura de pantalla.
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_WITHOUT_CAPTION = "[imagen sin texto]";
export const UNREADABLE_IMAGE = "[imagen que no se pudo abrir: pide que la reenvíen]";
// Videos (p. ej. la dueña muestra un producto). WhatsApp manda videos de hasta 16 MB sin comprimir.
export const MAX_VIDEO_BYTES = 16 * 1024 * 1024;
export const VIDEO_WITHOUT_CAPTION = "[video sin texto]";
export const UNREADABLE_VIDEO = "[video que no se pudo abrir: pide que lo reenvíen]";
// Pagos con comprobante más viejos que esto no se registran solos (se le pasan a la dueña).
export const RECEIPT_MAX_AGE_DAYS = 45;

/** Aviso a la dueña cuando se anota un abono por comprobante. */
export const RECEIPT_TEXTS = {
  ownerNotice: [
    "💸 *{name}* mandó un comprobante y le anoté el abono: {paid}{conversion}",
    "Ref {reference} · {bank} · {date}",
    "{balance}",
    "Cuando lo veas en tu banco dime «confirma {reference}»; si no llegó, «anula el pago {reference}».",
  ].join("\n"),
  conversion: " = {recorded} (tasa BCV {rate}, del {date})",
  unknownBank: "banco no indicado",
  notRecordedNotice: "⚠️ *{name}* me dijo que te pagó ({amount}, ref {reference}) pero no lo pude anotar: {reason}. Revísalo y, si te llegó, anótaselo tú: «abono {name} …».",
};

/** Frases con que un cliente dice que pagó todo lo que debía (se anota su saldo completo). */
export const PAID_IN_FULL_PHRASES = /\b(ese mismo monto|ese monto|mismo monto|lo que (te )?deb[ií]a|todo lo que (te )?deb|el total|completo|la totalidad)\b/i;

/** Aviso a la dueña cuando un cliente dice que pagó, sin comprobante (se anota igual: su palabra vale). */
export const CUSTOMER_WORD_PAYMENT_TEXTS = {
  ...RECEIPT_TEXTS,
  ownerNotice: [
    "💬 *{name}* me dijo que te pagó (sin comprobante) y le anoté el abono: {paid}{conversion}",
    "Ref {reference} · {bank} · {date}",
    "{balance}",
    "Cuando lo veas en tu banco dime «confirma {reference}»; si no llegó, «anula el pago {reference}».",
  ].join("\n"),
};
