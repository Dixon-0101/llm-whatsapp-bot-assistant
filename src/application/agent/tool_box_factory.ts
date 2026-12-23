import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { AgentTool } from "./agent_tool.js";
import { ToolBox } from "./tool_box.js";

/** Arma la caja de herramientas de un rol (dueña o cliente) para cada mensaje. */
export class ToolBoxFactory {
  constructor(private readonly tools: readonly AgentTool[]) {}

  forMessage(message: IncomingMessage): ToolBox {
    const available = this.tools.filter((tool) => tool.isAvailableFor?.(message) ?? true);
    return new ToolBox(available, message);
  }
}
