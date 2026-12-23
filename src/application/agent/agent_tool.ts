import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { ToolContext } from "./tool_context.js";
import type { ToolDefinition } from "./tool_definition.js";

export type ToolResult = Readonly<Record<string, unknown>>;

/** Una acción que el modelo puede pedir (patrón Strategy). Valida sus datos: nunca confía en el modelo. */
export interface AgentTool {
  readonly definition: ToolDefinition;
  // true si cambia datos (anotar, registrar, avisar): importa para no repetir nada si algo falla.
  readonly changesData: boolean;
  execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult>;
  /** Si existe y da false, el modelo ni siquiera ve la herramienta en ese mensaje. */
  isAvailableFor?(message: IncomingMessage): boolean;
}
