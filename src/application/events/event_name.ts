/** Catálogo cerrado de eventos del bot. Un evento nuevo se agrega aquí y en `EventPayloads`. */
export enum EventName {
  MESSAGE_RECEIVED = "message.received",
  REPLY_SENT = "reply.sent",
  REPLY_FAILED = "reply.failed",
  CONNECTION_OPENED = "connection.opened",
  CONNECTION_LOST = "connection.lost",
  // Cambió el saldo de un cliente (venta o abono registrado).
  DEBT_CHANGED = "debt.changed",
}
