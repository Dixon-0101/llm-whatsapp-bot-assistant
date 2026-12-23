/** Tipo de método de pago. Cada uno pide sus datos (ver `PaymentMethod`). */
export enum PaymentMethodKind {
  PAGO_MOVIL = "pago_movil",
  TRANSFER = "transfer",
  ZELLE = "zelle",
  BINANCE = "binance",
  CASH = "cash",
  OTHER = "other",
}
