import { ChatId } from "../../domain/chat_id.js";
import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { CustomerFinder } from "../commands/customer_finder.js";
import type { CustomerRepository } from "../ports/customer_repository.js";

/** A quién va un aviso. */
export interface ReminderTarget {
  readonly chatId: ChatId;
  readonly customerId: string | null;
  readonly name: string | null;
}

/**
 * El cliente solo puede programarse avisos a sí mismo; la dueña, a un cliente (por apodo) o a sí misma.
 * Siempre al teléfono, no al chat: así el aviso llega aunque WhatsApp cambie el identificador (LID) del chat.
 */
export class ReminderTargetResolver {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly finder: CustomerFinder,
  ) {}

  async forSender(message: IncomingMessage): Promise<ReminderTarget> {
    const phone = message.senderPhone;
    const customer = phone ? await this.customers.findByPhone(phone) : null;
    return {
      chatId: phone ? ChatId.from(phone.toWhatsAppJid()) : message.chatId,
      customerId: customer?.id ?? null,
      name: customer?.nickname.value ?? null,
    };
  }

  /** Lanza `CommandRejected` (con el texto para la dueña) si el apodo no existe. */
  async forCustomer(nickname: string): Promise<ReminderTarget> {
    const customer = await this.finder.byNickname(nickname);
    return { chatId: ChatId.from(customer.phone.toWhatsAppJid()), customerId: customer.id, name: customer.nickname.value };
  }
}
