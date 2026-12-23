/** Por qué se perdió la conexión de forma definitiva (no se resuelve reconectando solo). */
export enum ConnectionLossKind {
  // La sesión se invalidó: hay que volver a escanear el QR.
  LOGGED_OUT = "logged_out",
  // WhatsApp rechaza el número (probable baneo).
  BANNED = "banned",
  // Otra conexión abrió esta misma sesión y desplazó al bot.
  REPLACED = "replaced",
  // Cortes temporales que no se recuperaron tras el máximo de intentos.
  RECONNECT_EXHAUSTED = "reconnect_exhausted",
}
