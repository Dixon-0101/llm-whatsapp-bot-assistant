/** Resultado explícito de intentar responder un mensaje. */
export enum ReplyOutcome {
  SENT = "sent",
  NOT_SENT = "not_sent",
  // El envío falló sin saber si salió: no se reintenta para no duplicar.
  UNCONFIRMED = "unconfirmed",
  DUPLICATE = "duplicate",
}
