import { Intent } from "../domain/intent.js";

/**
 * Palabras que activan cada intención (sin importar mayúsculas ni tildes).
 * El orden importa: gana la primera que coincida, por eso "ayuda" va antes que el saludo.
 */
export const INTENT_KEYWORDS: ReadonlyMap<Intent, readonly string[]> = new Map([
  [Intent.HELP, ["ayuda", "menu", "opciones", "info"]],
  [Intent.GREETING, ["hola", "buenas", "buenos", "saludos", "hey"]],
]);
