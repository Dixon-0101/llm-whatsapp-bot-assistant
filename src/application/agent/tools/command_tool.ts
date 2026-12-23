import type { CommandRunner } from "../../commands/command_runner.js";
import type { OwnerCommand } from "../../commands/owner_command.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolContext } from "../tool_context.js";
import type { ToolDefinition } from "../tool_definition.js";

export type ArgsMapper = (args: Readonly<Record<string, unknown>>) => string[];

/**
 * Expone un comando de la dueña como herramienta del modelo (patrón Adapter): reutiliza su validación,
 * su protección contra duplicados y sus textos. El resultado es el mismo texto que vería la dueña.
 */
export class CommandTool implements AgentTool {
  constructor(
    readonly definition: ToolDefinition,
    readonly changesData: boolean,
    private readonly command: OwnerCommand,
    private readonly runner: CommandRunner,
    private readonly toArgs: ArgsMapper,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    const result = await this.runner.run(this.command, {
      args: this.toArgs(args),
      message: context.message,
      operationId: context.nextOperationId(),
    });
    return { result };
  }
}

/** Lee un argumento de texto del modelo; vacío si no vino o no es texto (la validación la hace el comando). */
export function textArg(args: Readonly<Record<string, unknown>>, name: string): string {
  const value = args[name];
  return typeof value === "string" ? value.trim() : "";
}
