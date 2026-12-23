import { randomUUID } from "node:crypto";
import { Reminder, ReminderRequester } from "../../../domain/reminder.js";
import { CommandRejected } from "../../commands/command_rejected.js";
import type { ReminderRepository } from "../../ports/reminder_repository.js";
import { type LocalClock, minutesOf } from "../../reminders/local_clock.js";
import type { ReminderPolicy } from "../../reminders/reminder_policy.js";
import type { ReminderTarget, ReminderTargetResolver } from "../../reminders/reminder_target_resolver.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolContext } from "../tool_context.js";
import type { ToolDefinition } from "../tool_definition.js";
import { textArg } from "./command_tool.js";

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;
const MIN_MINUTES_AHEAD = 1;
const MAX_TOPIC_LENGTH = 300;

export interface ScheduleReminderDeps {
  readonly reminders: ReminderRepository;
  readonly targets: ReminderTargetResolver;
  readonly clock: LocalClock;
  readonly policy: ReminderPolicy;
  // "lunes, 23 de noviembre, 7:30" en la zona del comercio, para confirmarlo.
  readonly describe: (instant: Date) => string;
  readonly now: () => Date;
  readonly newId?: () => string;
}

/**
 * Programa un aviso: el cliente para sí mismo («avísame mañana temprano para pagarte») o la dueña para un cliente
 * («avísale a María el lunes que me debe») o para sí misma. Lo envía `ReminderDispatcher` a su hora.
 */
export class ScheduleReminderTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly requestedBy: ReminderRequester,
    private readonly deps: ScheduleReminderDeps,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    const dueAt = this.dueAt(args);
    const problem = this.problemWith(dueAt);
    if (problem || !dueAt) {
      return { error: problem ?? "Give in_minutes, or date (YYYY-MM-DD) and time (HH:MM, 24h)." };
    }
    const topic = textArg(args, "topic").slice(0, MAX_TOPIC_LENGTH);
    if (!topic) {
      return { error: "topic is required: what to remind, in Spanish (e.g. \"pagar los productos\")." };
    }
    try {
      const target = await this.target(args, context);
      const pending = await this.deps.reminders.pendingFor(target.chatId.value);
      if (pending.length >= this.deps.policy.maxPendingPerChat) {
        return { error: `This chat already has ${pending.length} pending reminders (the maximum). Nothing was scheduled.` };
      }
      await this.deps.reminders.add(new Reminder({
        id: (this.deps.newId ?? randomUUID)(),
        chatId: target.chatId,
        customerId: target.customerId,
        dueAt,
        topic,
        aboutDebt: args.about_debt === true && target.customerId !== null,
        requestedBy: this.requestedBy,
        createdAt: this.deps.now(),
        sourceOperationId: context.nextOperationId(),
      }));
      return { scheduled: true, for: target.name ?? "you", when: this.deps.describe(dueAt) };
    } catch (error) {
      if (error instanceof CommandRejected) {
        return { result: error.reply };
      }
      throw error;
    }
  }

  // «dentro de 5 minutos» → in_minutes; «mañana temprano» → date + time.
  private dueAt(args: Readonly<Record<string, unknown>>): Date | null {
    const minutes = Number(args.in_minutes);
    if (Number.isInteger(minutes) && minutes >= MIN_MINUTES_AHEAD) {
      return new Date(this.deps.now().getTime() + minutes * MS_PER_MINUTE);
    }
    return this.deps.clock.toInstant(textArg(args, "date"), textArg(args, "time"));
  }

  private problemWith(dueAt: Date | null): string | null {
    if (!dueAt) {
      return null;
    }
    const now = this.deps.now();
    if (dueAt.getTime() <= now.getTime()) {
      return "That date and time already passed: ask when.";
    }
    if (dueAt.getTime() - now.getTime() > this.deps.policy.maxDaysAhead * MS_PER_DAY) {
      return `At most ${this.deps.policy.maxDaysAhead} days ahead.`;
    }
    const minute = this.deps.clock.minuteOfDay(dueAt);
    if (minute < minutesOf(this.deps.policy.earliest) || minute > minutesOf(this.deps.policy.latest)) {
      return `Only between ${this.deps.policy.earliest} and ${this.deps.policy.latest} local time: suggest a time in that range.`;
    }
    return null;
  }

  private target(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ReminderTarget> {
    const nickname = textArg(args, "nickname");
    if (this.requestedBy === ReminderRequester.OWNER && nickname) {
      return this.deps.targets.forCustomer(nickname);
    }
    return this.deps.targets.forSender(context.message);
  }
}
