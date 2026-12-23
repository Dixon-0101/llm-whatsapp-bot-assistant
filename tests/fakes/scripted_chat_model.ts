import type { ChatModel } from "../../src/application/agent/chat_model.js";
import type { ChatRequest } from "../../src/application/agent/chat_request.js";

export interface ScriptedCall {
  readonly name: string;
  readonly args: Record<string, unknown>;
}

/** Modelo falso: ejecuta las herramientas indicadas, en orden, y responde un texto fijo. */
export class ScriptedChatModel implements ChatModel {
  readonly requests: ChatRequest[] = [];
  readonly toolResults: Record<string, unknown>[] = [];

  constructor(
    private readonly calls: readonly ScriptedCall[],
    private readonly answer: string | Error = "Listo ✅",
  ) {}

  async reply(request: ChatRequest): Promise<string> {
    this.requests.push(request);
    for (const call of this.calls) {
      this.toolResults.push({ ...(await request.tools.run(call.name, call.args)) });
    }
    if (this.answer instanceof Error) {
      throw this.answer;
    }
    return this.answer;
  }
}
