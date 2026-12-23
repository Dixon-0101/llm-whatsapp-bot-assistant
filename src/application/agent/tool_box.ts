import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { AgentTool, ToolResult } from "./agent_tool.js";
import type { ToolDefinition } from "./tool_definition.js";

const OPERATION_SEPARATOR = "#";

/** Las herramientas permitidas para UN mensaje, con su contexto. Recuerda si alguna cambió datos. */
export class ToolBox {
  private operations = 0;
  private changed = false;
  private readonly called = new Set<string>();

  constructor(
    private readonly tools: readonly AgentTool[],
    private readonly message: IncomingMessage,
  ) {}

  get definitions(): ToolDefinition[] {
    return this.tools.map((tool) => tool.definition);
  }

  get changedData(): boolean {
    return this.changed;
  }

  /** true si en este mensaje ya se usó esa herramienta. */
  wasCalled(name: string): boolean {
    return this.called.has(name);
  }

  async run(name: string, args: Readonly<Record<string, unknown>>): Promise<ToolResult> {
    const tool = this.tools.find((candidate) => candidate.definition.name === name);
    if (!tool) {
      return { error: `Unknown tool: ${name}` };
    }
    // Se marca antes de ejecutar: si falla a mitad de camino, puede que ya haya cambiado algo.
    this.changed ||= tool.changesData;
    this.called.add(name);
    const result = await tool.execute(args, {
      message: this.message,
      nextOperationId: () => `${this.message.id}${OPERATION_SEPARATOR}${++this.operations}`,
    });
    return "error" in result ? { ...result, outcome: FAILED } : result;
  }
}

// El modelo llegó a responder «ya lo registré» después de un error: cada error lo dice con todas las letras.
const FAILED = "FAILED: nothing was done. Do not say it was done, nor that you told the owner unless a tool did it or says so. To retry, call the tool again now (never promise to try later); otherwise ask for what is missing or explain what failed.";
