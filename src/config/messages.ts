/**
 * Textos que lee el cliente. Son datos: se editan aquí, nunca dentro de la lógica.
 * La voz es la de una asistente que el comercio contrató para atender desde su propio teléfono.
 * Marcadores: {assistant} (nombre de la asistente) y {business} (nombre del comercio).
 */
export const MESSAGES = {
  greeting: "¡Hola! 👋 Soy {assistant}, asistente de {business}. ¿En qué te puedo ayudar? Si quieres ver las opciones, escribe *ayuda*.",
  help: "Por ahora te puedo ayudar con tu saldo pendiente, que siempre verás fijado arriba en este chat 📌. Muy pronto también con precios y pedidos. 🙌",
  fallback: "Déjame revisarlo y te respondo en cuanto pueda 🙏. Si quieres ver en qué te puedo ayudar, escribe *ayuda*.",
} as const;

/** Aviso a la dueña cuando un cliente compra algo que hay en stock (ya quedó anotado). */
export const CUSTOMER_ORDER_TEXTS = {
  ownerNotice: "🛒 *{name}* compró y se lo anoté: {items} = {total}{note}\nAhora debe: {balance}{low_stock}",
  noteLine: "\n📝 {note}",
  lowStockLine: "\n⚠️ Quedan pocas: {items}",
  shortageNotice: "📈 *{name}* pidió {requested} × {product} y solo quedan {available}. No le anoté nada; le ofrecí las que hay.",
} as const;

/** Fotos y videos de productos: máximo por producto y pie con que se envían (marcadores {name} {price}). */
export const MAX_MEDIA_PER_PRODUCT = 5;
export const PRODUCT_MEDIA_CAPTION = "📸 {name} · {price}";

/** Cómo se muestran los métodos de pago (los arma `PaymentMethodsText`). */
export const PAYMENT_METHODS_TEXTS = {
  headers: {
    pago_movil: "📲 *Pago Móvil*",
    transfer: "🏦 *Transferencia*",
    zelle: "💵 *Zelle*",
    binance: "🪙 *Binance*",
    cash: "💵 *Efectivo*",
    other: "💳 *Otros*",
  },
  idDocument: "C.I. {document}",
  holder: "a nombre de {holder}",
  currency: "en {currency}",
  cashWithoutNotes: "en persona",
  separator: " · ",
} as const;

/** Nombre con que se habla de cada tipo de método («Pago Móvil Banesco»). */
export const PAYMENT_METHOD_KIND_NAMES = {
  pago_movil: "Pago Móvil",
  transfer: "Transferencia",
  zelle: "Zelle",
  binance: "Binance",
  cash: "Efectivo",
  other: "Otro",
} as const;

