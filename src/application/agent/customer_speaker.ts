import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import { renderTemplate } from "../text/render_template.js";

export interface CustomerSpeakerTexts {
  // Marcador {name}.
  readonly known: string;
  readonly unknown: string;
}

/**
 * Quién escribe, para el prompt del cliente. Sin esto el modelo decía «no tengo tu nombre» aunque estuviera
 * registrado: el nombre solo venía si consultaba la herramienta de saldo.
 */
export class CustomerSpeaker {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly texts: CustomerSpeakerTexts,
  ) {}

  async lineFor(message: IncomingMessage): Promise<string> {
    const customer = message.senderPhone ? await this.customers.findByPhone(message.senderPhone) : null;
    return customer ? renderTemplate(this.texts.known, { name: customer.nickname.value }) : this.texts.unknown;
  }
}
