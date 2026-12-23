import type { IncomingMessage } from "../../domain/incoming_message.js";
import { MessageText } from "../../domain/message_text.js";
import { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { ReplyBuilder } from "../reply/reply_builder.js";
import type { CommandName } from "./command_name.js";
import type { CommandParser } from "./command_parser.js";
import type { CommandRunner } from "./command_runner.js";
import type { OwnerCommand } from "./owner_command.js";

/** Interpreta los mensajes de la dueña como comandos de texto y le responde con el resultado. */
export class OwnerCommandService implements ReplyBuilder {
  constructor(
    private readonly parser: CommandParser,
    private readonly commands: ReadonlyMap<CommandName, OwnerCommand>,
    private readonly help: OwnerCommand,
    private readonly runner: CommandRunner,
  ) {}

  async buildReply(message: IncomingMessage): Promise<OutgoingMessage> {
    const parsed = this.parser.parse(message.text);
    const command = (parsed && this.commands.get(parsed.name)) ?? this.help;
    const reply = await this.runner.run(command, { args: parsed?.args ?? [], message, operationId: message.id });
    return new OutgoingMessage(message.chatId, MessageText.from(reply));
  }
}
