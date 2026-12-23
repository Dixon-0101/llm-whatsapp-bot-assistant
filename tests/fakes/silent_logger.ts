import type { LogContext, Logger } from "../../src/application/ports/logger.js";

export interface LogEntry {
  readonly level: string;
  readonly message: string;
  readonly context?: LogContext;
}

/** Logger que no imprime y guarda las entradas para poder revisarlas. */
export class SilentLogger implements Logger {
  readonly entries: LogEntry[] = [];

  debug(message: string, context?: LogContext): void {
    this.entries.push({ level: "debug", message, context });
  }

  info(message: string, context?: LogContext): void {
    this.entries.push({ level: "info", message, context });
  }

  warn(message: string, context?: LogContext): void {
    this.entries.push({ level: "warn", message, context });
  }

  error(message: string, context?: LogContext): void {
    this.entries.push({ level: "error", message, context });
  }
}
