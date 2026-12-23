import { ChatId } from "../../../domain/chat_id.js";
import { MessageText } from "../../../domain/message_text.js";
import { OutgoingMessage } from "../../../domain/outgoing_message.js";
import type { PhoneNumber } from "../../../domain/phone_number.js";
import type { CustomerRepository } from "../../ports/customer_repository.js";
import type { MessageSender } from "../../ports/message_sender.js";
import { renderTemplate } from "../../text/render_template.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolContext } from "../tool_context.js";
import { textArg } from "./command_tool.js";
import type { ToolDefinition } from "../tool_definition.js";

const MS_PER_MINUTE = 60 * 1000;
// Avisos por chat dentro de la ventana (`cooldownMinutes`): evita que un chat llene de avisos a la dueña.
const MAX_FORWARDS_PER_WINDOW = 3;
const MAX_SUMMARY_LENGTH = 1000;

export interface ForwardToOwnerSettings {
  readonly owners: readonly PhoneNumber[];
  // Marcadores: {name} {phone} {summary}.
  readonly template: string;
  readonly unknownName: string;
  // Evita que un mismo chat llene de avisos a la dueña.
  readonly cooldownMinutes: number;
}

/** Le pasa a la dueña lo que la asistente no puede resolver (pedidos, precios, pagos, quejas). */
export class ForwardToOwnerTool implements AgentTool {
  readonly changesData = true;
  private readonly forwardsByChat = new Map<string, number[]>();

  constructor(
    readonly definition: ToolDefinition,
    private readonly settings: ForwardToOwnerSettings,
    private readonly customers: CustomerRepository,
    private readonly sender: MessageSender,
    private readonly now: () => Date,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    const summary = textArg(args, "summary").slice(0, MAX_SUMMARY_LENGTH);
    if (!summary) {
      return { error: "summary is required" };
    }
    const chat = context.message.chatId.value;
    if (this.recentForwards(chat).length >= MAX_FORWARDS_PER_WINDOW) {
      return {
        error: "Not sent: this chat already sent several notices to the owner in the last minutes. Tell the customer " +
          "the owner already has their messages and will answer; do not say you told her this one.",
      };
    }
    await this.notifyOwners(await this.describeSender(context), summary);
    this.forwardsByChat.set(chat, [...this.recentForwards(chat), this.now().getTime()]);
    return { forwarded: true };
  }

  // Antes era un solo aviso cada 10 min: un segundo pedido distinto («¿apartar? ¿cuotas?») se perdía en silencio.
  private recentForwards(chat: string): number[] {
    const since = this.now().getTime() - this.settings.cooldownMinutes * MS_PER_MINUTE;
    return (this.forwardsByChat.get(chat) ?? []).filter((at) => at > since);
  }


  private async describeSender(context: ToolContext): Promise<{ name: string; phone: string }> {
    const phone = context.message.senderPhone;
    const customer = phone ? await this.customers.findByPhone(phone) : null;
    return {
      name: customer?.nickname.value ?? this.settings.unknownName,
      // La dueña necesita el número completo para escribirle al cliente.
      phone: phone ? `+${phone.digits}` : context.message.chatId.value,
    };
  }

  private async notifyOwners(sender: { name: string; phone: string }, summary: string): Promise<void> {
    const text = MessageText.from(renderTemplate(this.settings.template, { ...sender, summary }));
    for (const owner of this.settings.owners) {
      await this.sender.send(new OutgoingMessage(ChatId.from(owner.toWhatsAppJid()), text));
    }
  }
}
