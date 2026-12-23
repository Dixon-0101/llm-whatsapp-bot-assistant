import { ChatId } from "../../../domain/chat_id.js";
import { MessageText } from "../../../domain/message_text.js";
import { OutgoingMessage } from "../../../domain/outgoing_message.js";
import { CommandRejected } from "../../commands/command_rejected.js";
import type { CustomerFinder } from "../../commands/customer_finder.js";
import type { MessageSender } from "../../ports/message_sender.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolDefinition } from "../tool_definition.js";
import { textArg } from "./command_tool.js";

const MAX_LENGTH = 1000;

/**
 * La dueña le pide a la asistente que le diga o pregunte algo a un cliente («pregúntale si las va a querer»).
 * Se envía al chat del cliente y queda en su historial, así que cuando el cliente responde la asistente tiene el
 * contexto y sigue la conversación allí.
 */
export class MessageCustomerTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly finder: CustomerFinder,
    private readonly sender: MessageSender,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>): Promise<ToolResult> {
    const text = textArg(args, "text").slice(0, MAX_LENGTH);
    if (!text) {
      return { error: "text is required: the message for the customer, in Spanish, in your own voice." };
    }
    try {
      const customer = await this.finder.byNickname(textArg(args, "nickname"));
      await this.sender.send(new OutgoingMessage(ChatId.from(customer.phone.toWhatsAppJid()), MessageText.from(text)));
      return { sent: true, to: customer.nickname.value };
    } catch (error) {
      if (error instanceof CommandRejected) {
        return { result: error.reply };
      }
      throw error;
    }
  }
}
