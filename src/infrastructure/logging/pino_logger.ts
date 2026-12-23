import type { Logger as Pino } from "pino";
import type { LogContext, Logger } from "../../application/ports/logger.js";

/** Adapta pino a la interfaz `Logger` de la aplicación. */
export class PinoLogger implements Logger {
  constructor(private readonly pino: Pino) {}

  debug(message: string, context: LogContext = {}): void {
    this.pino.debug(context, message);
  }

  info(message: string, context: LogContext = {}): void {
    this.pino.info(context, message);
  }

  warn(message: string, context: LogContext = {}): void {
    this.pino.warn(context, message);
  }

  error(message: string, context: LogContext = {}): void {
    this.pino.error(context, message);
  }
}
