import type { DebtPinService } from "../application/debt/debt_pin_service.js";
import { describeError } from "../application/errors/describe_error.js";
import type { Logger } from "../application/ports/logger.js";

const MS_PER_MINUTE = 60 * 1000;

export interface PinRenewalSettings {
  readonly renewAfterDays: number;
  readonly checkEveryMinutes: number;
  // Cuántos clientes se pasan a un número nuevo en cada revisión (tras un baneo).
  readonly lineMigrationBatch: number;
}

/**
 * Revisa cada cierto tiempo los mensajes de deuda fijados:
 * 1) renueva los que están por vencer (WhatsApp los desfija solo a los 30 días);
 * 2) si el bot cambió de número, rehace una tanda de saldos fijados en el número anterior.
 * Si un intento falla, el siguiente lo vuelve a probar.
 */
export class PinRenewalWorker {
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly pins: DebtPinService,
    private readonly settings: PinRenewalSettings,
    private readonly logger: Logger,
  ) {}

  start(): void {
    this.timer = setInterval(() => void this.check(), this.settings.checkEveryMinutes * MS_PER_MINUTE);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  async check(): Promise<void> {
    try {
      const renewed = await this.pins.renewDue(this.settings.renewAfterDays);
      const moved = await this.pins.moveToCurrentLine(this.settings.lineMigrationBatch);
      this.logger.info("Pin check finished", { renewed, moved });
    } catch (error) {
      this.logger.error("Pin check failed", { error: describeError(error) });
    }
  }
}
