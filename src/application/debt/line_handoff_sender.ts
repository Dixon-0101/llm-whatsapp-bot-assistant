import type { OutgoingMessage } from "../../domain/outgoing_message.js";
import { describeError } from "../errors/describe_error.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import type { LineIdentity } from "../ports/line_identity.js";
import type { Logger } from "../ports/logger.js";
import type { MessageSender } from "../ports/message_sender.js";
import type { PinnedDebtRepository } from "../ports/pinned_debt_repository.js";
import type { SentMessage } from "../ports/sent_message.js";

/**
 * Decorador: si el bot cambió de número y le va a escribir a un cliente cuyo saldo quedó fijado desde el número
 * anterior, primero hace el traspaso (presentación desde el número nuevo y saldo fijado) y después envía el mensaje.
 * Así el cliente recibe todo junto y en orden. Antes lo hacía solo la revisión periódica, que podía llegar 46 minutos
 * después de un aviso y parecía un segundo aviso.
 * `handOff` es `DebtPinService.refresh`, que usa el sender sin este decorador (no se llama a sí mismo).
 */
export class LineHandoffSender implements MessageSender {
  constructor(
    private readonly inner: MessageSender,
    private readonly customers: CustomerRepository,
    private readonly pins: PinnedDebtRepository,
    private readonly line: LineIdentity,
    private readonly handOff: (customerId: string) => Promise<void>,
    private readonly logger: Logger,
  ) {}

  async send(message: OutgoingMessage): Promise<SentMessage> {
    await this.handOffIfNeeded(message);
    return this.inner.send(message);
  }

  // Un fallo aquí no impide el mensaje: la revisión periódica lo vuelve a intentar.
  private async handOffIfNeeded(message: OutgoingMessage): Promise<void> {
    try {
      const phone = message.chatId.toPhone() ?? message.replyTo?.senderPhone ?? null;
      const customer = phone ? await this.customers.findByPhone(phone) : null;
      const pinned = customer ? await this.pins.find(customer.id) : null;
      if (customer && pinned && !pinned.isOnLine(this.line.current())) {
        await this.handOff(customer.id);
      }
    } catch (error) {
      this.logger.warn("Line handoff before sending failed", { error: describeError(error) });
    }
  }
}
