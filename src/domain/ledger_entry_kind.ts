/** Tipo de movimiento en la cuenta de un cliente. */
export enum LedgerEntryKind {
  // Aumenta la deuda.
  SALE = "sale",
  // La reduce.
  PAYMENT = "payment",
  // Anula un pago que no llegó: vuelve a subir la deuda (el pago original no se borra).
  PAYMENT_REVERSAL = "payment_reversal",
  // Deshace una anulación hecha por error: el pago vuelve a contar (enlazado por la misma referencia).
  PAYMENT_RESTORATION = "payment_restoration",
  // Descuento que da la dueña: baja la deuda.
  DISCOUNT = "discount",
  // Anula una venta (la devuelve completa; si era por productos, el stock vuelve). Enlazada con `cancelsEntryId`.
  SALE_CANCELLATION = "sale_cancellation",
}
