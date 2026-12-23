/** Cuándo responde la asistente citando el mensaje original. */
export enum QuoteMode {
  // Solo si ayuda: la persona escribió algo más antes de la respuesta, o ella misma citó un mensaje.
  AUTO = "auto",
  ALWAYS = "always",
  NEVER = "never",
}
