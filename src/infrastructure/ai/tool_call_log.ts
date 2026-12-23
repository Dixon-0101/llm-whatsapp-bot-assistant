import type { Logger } from "../../application/ports/logger.js";

// Datos de las herramientas que se registran en el log para diagnosticar (montos, monedas, fechas). Nunca
// teléfonos, apodos ni textos: no son necesarios para entender qué hizo el modelo.
const LOGGED_ARGS = ["amount", "currency", "from", "to", "paid_on"] as const;

/** Registra qué herramienta pidió el modelo, solo con los datos seguros de arriba. */
export function logToolCall(logger: Logger, tool: string, args: Readonly<Record<string, unknown>>): void {
  const logged = Object.fromEntries(LOGGED_ARGS.filter((key) => key in args).map((key) => [key, args[key]]));
  logger.info("Tool call", { tool, ...logged });
}
