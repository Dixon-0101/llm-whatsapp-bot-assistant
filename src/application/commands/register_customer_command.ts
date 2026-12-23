import { randomUUID } from "node:crypto";
import { Customer } from "../../domain/customer.js";
import { Nickname } from "../../domain/nickname.js";
import { PhoneNumber } from "../../domain/phone_number.js";
import { DuplicateCustomer } from "../errors/duplicate_customer.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import type { WhatsAppDirectory } from "../ports/whatsapp_directory.js";
import { renderTemplate } from "../text/render_template.js";
import type { CommandInput } from "./command_input.js";
import { CommandRejected } from "./command_rejected.js";
import type { OwnerCommand } from "./owner_command.js";
import type { OwnerTexts } from "./owner_texts.js";

export interface RegisterCustomerDeps {
  readonly customers: CustomerRepository;
  readonly directory: WhatsAppDirectory;
  readonly texts: OwnerTexts;
  readonly defaultCountryCode: string;
  readonly newId?: () => string;
}

/** "cliente 0412-1234567 Maria": registra un cliente con su teléfono y el apodo que usará la dueña. */
export class RegisterCustomerCommand implements OwnerCommand {
  readonly usage: string;

  constructor(private readonly deps: RegisterCustomerDeps) {
    this.usage = deps.texts.usageRegisterCustomer;
  }

  async execute({ args }: CommandInput): Promise<string> {
    const [phoneText = "", nicknameText = "", ...extra] = args;
    if (extra.length > 0) {
      throw new CommandRejected(renderTemplate(this.deps.texts.invalidInput, { usage: this.usage }));
    }
    const phone = PhoneNumber.parse(phoneText, this.deps.defaultCountryCode);
    const nickname = Nickname.from(nicknameText);
    await this.assertHasWhatsApp(phone);
    await this.add(new Customer({ id: this.newId(), nickname, phone, introducedLine: null }));
    return renderTemplate(this.deps.texts.customerRegistered, { name: nickname.value, phone: phone.masked() });
  }

  private async assertHasWhatsApp(phone: PhoneNumber): Promise<void> {
    if (!(await this.deps.directory.hasWhatsApp(phone))) {
      throw new CommandRejected(renderTemplate(this.deps.texts.phoneWithoutWhatsApp, { phone: phone.masked() }));
    }
  }

  private async add(customer: Customer): Promise<void> {
    try {
      await this.deps.customers.add(customer);
    } catch (error) {
      if (!(error instanceof DuplicateCustomer)) {
        throw error;
      }
      const template = error.field === "nickname" ? this.deps.texts.duplicateNickname : this.deps.texts.duplicatePhone;
      throw new CommandRejected(renderTemplate(template, { name: customer.nickname.value }));
    }
  }

  private newId(): string {
    return (this.deps.newId ?? randomUUID)();
  }
}
