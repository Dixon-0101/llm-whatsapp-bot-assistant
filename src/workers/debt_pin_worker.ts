import type { DebtPinService } from "../application/debt/debt_pin_service.js";
import { describeError } from "../application/errors/describe_error.js";
import type { EventBus } from "../application/events/event_bus.js";
import { EventName } from "../application/events/event_name.js";
import type { Logger } from "../application/ports/logger.js";

/**
 * Cuando cambia el saldo de un cliente, actualiza el mensaje fijado en su chat: al instante, salvo si la dueña anuló
 * un pago. Entonces espera un poco, porque puede ser un error que deshace enseguida («ahora sí lo encontré»): si
 * en ese rato lo restaura, el saldo vuelve a ser el fijado y el cliente no recibe «debes € 15» y luego «quedaste en
 * cero». Cualquier otro cambio en la espera la cancela y actualiza con el saldo de ese momento.
 */
export class DebtPinWorker {
  private readonly pending = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly events: EventBus,
    private readonly pins: DebtPinService,
    private readonly delayMs: number,
    private readonly logger: Logger,
  ) {}

  start(): void {
    this.events.subscribe(EventName.DEBT_CHANGED, async ({ customerId, reversal }) => {
      if (reversal) {
        return this.schedule(customerId);
      }
      clearTimeout(this.pending.get(customerId));
      await this.refresh(customerId);
    });
  }

  stop(): void {
    this.pending.forEach((timer) => clearTimeout(timer));
    this.pending.clear();
  }

  private schedule(customerId: string): void {
    clearTimeout(this.pending.get(customerId));
    this.pending.set(customerId, setTimeout(() => void this.refresh(customerId), this.delayMs));
  }

  private async refresh(customerId: string): Promise<void> {
    this.pending.delete(customerId);
    try {
      await this.pins.refresh(customerId);
    } catch (error) {
      this.logger.error("Debt pin refresh failed", { customerId, error: describeError(error) });
    }
  }
}
