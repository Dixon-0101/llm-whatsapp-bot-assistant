import { ReminderRequester } from "../../../domain/reminder.js";
import { CommandRejected } from "../../commands/command_rejected.js";
import type { ReminderRepository } from "../../ports/reminder_repository.js";
import type { ReminderTargetResolver } from "../../reminders/reminder_target_resolver.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolContext } from "../tool_context.js";
import type { ToolDefinition } from "../tool_definition.js";
import { textArg } from "./command_tool.js";

/** «Ya no hace falta que me avises»: cancela los avisos pendientes de quien escribe (o, la dueña, los de un cliente). */
export class CancelRemindersTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly requestedBy: ReminderRequester,
    private readonly reminders: ReminderRepository,
    private readonly targets: ReminderTargetResolver,
    private readonly now: () => Date,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    try {
      const nickname = textArg(args, "nickname");
      const target = this.requestedBy === ReminderRequester.OWNER && nickname
        ? await this.targets.forCustomer(nickname)
        : await this.targets.forSender(context.message);
      return { cancelled: await this.reminders.cancelPendingFor(target.chatId.value, this.now()) };
    } catch (error) {
      if (error instanceof CommandRejected) {
        return { result: error.reply };
      }
      throw error;
    }
  }
}
