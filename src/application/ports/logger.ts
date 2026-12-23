export type LogContext = Record<string, unknown>;

/** Registro de eventos técnicos. El contexto nunca debe llevar datos personales ni secretos. */
export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
}
