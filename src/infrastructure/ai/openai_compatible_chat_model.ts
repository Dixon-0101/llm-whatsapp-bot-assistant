import type { ChatModel } from "../../application/agent/chat_model.js";
import { ChatModelFailed } from "../../application/agent/chat_model_failed.js";
import type { ChatRequest } from "../../application/agent/chat_request.js";
import { ChatRole } from "../../application/agent/chat_role.js";
import type { ToolBox } from "../../application/agent/tool_box.js";
import type { Logger } from "../../application/ports/logger.js";
import { logToolCall } from "./tool_call_log.js";

// Una respuesta de WhatsApp no necesita más, y acota el costo por mensaje.
const MAX_OUTPUT_TOKENS = 2048;
const MAX_TOOL_ROUNDS = 6;
const EMPTY_REPLY_NUDGE = "(Now answer the person with one short message about what was done.)";
// Errores que vale la pena reintentar: tiempo agotado, límite de uso, servidor saturado.
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const RETRY_BASE_DELAY_MS = 1000;
const RETRY_MAX_DELAY_MS = 8000;

export interface OpenAiCompatibleSettings {
  // Hasta el `/v1` del router (p. ej. http://127.0.0.1:20128/v1). LLM elige proveedor y modelo.
  readonly baseUrl: string;
  // Vacía si el router corre sin REQUIRE_API_KEY.
  readonly apiKey: string | null;
  readonly model: string;
  readonly timeoutMs: number;
  // Intentos por llamada, incluido el primero. Reintentar es seguro: la llamada en sí no tiene efectos.
  readonly retryAttempts: number;
}

interface ToolCall {
  readonly id: string;
  readonly type: "function";
  readonly function: { readonly name: string; readonly arguments: string };
}

interface AssistantMessage {
  readonly role: "assistant";
  readonly content: string | null;
  readonly tool_calls?: readonly ToolCall[];
  // Modo de razonamiento (DeepSeek y otros): hay que devolverlo en la misma vuelta de herramientas.
  readonly reasoning_content?: string | null;
}

type Message =
  | { readonly role: "system" | "user"; readonly content: string | readonly ContentPart[] }
  | AssistantMessage
  | { readonly role: "tool"; readonly tool_call_id: string; readonly content: string };

type ContentPart =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "image_url"; readonly image_url: { readonly url: string } };

interface CompletionResponse {
  readonly choices?: readonly { readonly message?: AssistantMessage }[];
  readonly usage?: {
    readonly prompt_tokens?: number;
    readonly completion_tokens?: number;
    // Caché: DeepSeek lo reporta suelto; OpenAI, dentro de prompt_tokens_details.
    readonly prompt_cache_hit_tokens?: number;
    readonly prompt_tokens_details?: { readonly cached_tokens?: number };
  };
}

interface Usage {
  input: number;
  cached: number;
  output: number;
}

/**
 * `ChatModel` sobre LLM (`/chat/completions`, formato OpenAI). El router decide el proveedor y el
 * modelo detrás de un solo endpoint: aquí solo se conversa, se leen imágenes (comprobantes) y se usan las
 * herramientas, con el historial que pone la aplicación (sin estado guardado en el router).
 */
export class OpenAiCompatibleChatModel implements ChatModel {
  constructor(
    private readonly settings: OpenAiCompatibleSettings,
    private readonly logger: Logger,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  async reply(request: ChatRequest): Promise<string> {
    const messages: Message[] = [
      { role: "system", content: request.systemPrompt },
      ...request.history.map((turn): Message => (turn.role === ChatRole.USER
        ? { role: "user", content: turn.text }
        : { role: "assistant", content: turn.text })),
      userTurn(request),
    ];
    const tools = request.tools.definitions.map((tool) => ({
      type: "function" as const,
      function: { name: tool.name, description: tool.description, parameters: tool.parameters },
    }));
    const usage: Usage = { input: 0, cached: 0, output: 0 };
    let nudged = false;
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await this.complete(messages, tools);
      addUsage(usage, response.usage);
      const message = response.choices?.[0]?.message;
      const calls = message?.tool_calls ?? [];
      if (calls.length === 0 && !message?.content?.trim() && round > 0 && !nudged) {
        // Tras usar herramientas a veces responde vacío; se le pide una vez una línea corta.
        nudged = true;
        messages.push({ role: "user", content: EMPTY_REPLY_NUDGE });
        this.logger.warn("LLM returned an empty reply after tools; asking again");
        continue;
      }
      if (calls.length === 0) {
        this.logger.info("AI usage", { provider: "llm", model: this.settings.model, rounds: round + 1, ...usage });
        return finalText(message?.content);
      }
      // El turno del modelo va tal cual (con sus llamadas y, si hay, su razonamiento), seguido de cada resultado.
      messages.push({
        role: "assistant",
        content: message?.content ?? null,
        tool_calls: calls,
        ...(message?.reasoning_content ? { reasoning_content: message.reasoning_content } : {}),
      });
      messages.push(...await this.runCalls(calls, request.tools));
    }
    throw new ChatModelFailed(`more than ${MAX_TOOL_ROUNDS} tool rounds`);
  }

  // En orden: dos ventas seguidas deben anotarse en el orden en que se pidieron.
  private async runCalls(calls: readonly ToolCall[], tools: ToolBox): Promise<Message[]> {
    const results: Message[] = [];
    for (const call of calls) {
      const args = parseArgs(call.function.arguments);
      logToolCall(this.logger, call.function.name, args ?? {});
      const result = args === null
        ? { error: "The tool arguments were not valid JSON. Call the tool again with valid arguments." }
        : await tools.run(call.function.name, args);
      results.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
    return results;
  }

  private async complete(messages: readonly Message[], tools: readonly unknown[]): Promise<CompletionResponse> {
    const body = JSON.stringify({
      model: this.settings.model,
      messages,
      max_tokens: MAX_OUTPUT_TOKENS,
      stream: false,
      ...(tools.length > 0 ? { tools } : {}),
    });
    for (let attempt = 1; ; attempt++) {
      const status = await this.post(body);
      if (typeof status !== "number") {
        return status;
      }
      if (!RETRYABLE_STATUS.has(status) || attempt >= this.settings.retryAttempts) {
        // Solo el estado: el cuerpo del error podría repetir datos de la petición.
        throw new ChatModelFailed(status === 0 ? "LLM request failed" : `LLM API status ${status}`);
      }
      await this.sleep(Math.min(RETRY_BASE_DELAY_MS * 2 ** (attempt - 1), RETRY_MAX_DELAY_MS));
    }
  }

  // La respuesta, o el estado HTTP del error (0 si no hubo respuesta: red o tiempo agotado).
  private async post(body: string): Promise<CompletionResponse | number> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.settings.apiKey) {
      headers.Authorization = `Bearer ${this.settings.apiKey}`;
    }
    try {
      const response = await this.fetchFn(`${this.settings.baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(this.settings.timeoutMs),
      });
      return response.ok ? (await response.json()) as CompletionResponse : response.status;
    } catch {
      return 0;
    }
  }
}

// El texto y, si hay, las imágenes del mensaje (data URL en base64): así el modelo lee un comprobante.
function userTurn(request: ChatRequest): Message {
  if (request.images.length === 0) {
    return { role: "user", content: request.userMessage };
  }
  return {
    role: "user",
    content: [
      { type: "text", text: request.userMessage },
      ...request.images.map((image): ContentPart => ({
        type: "image_url",
        image_url: { url: `data:${image.mimeType};base64,${Buffer.from(image.data).toString("base64")}` },
      })),
    ],
  };
}

function parseArgs(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function addUsage(usage: Usage, reported: CompletionResponse["usage"]): void {
  usage.input += reported?.prompt_tokens ?? 0;
  usage.cached += reported?.prompt_cache_hit_tokens ?? reported?.prompt_tokens_details?.cached_tokens ?? 0;
  usage.output += reported?.completion_tokens ?? 0;
}

function finalText(text: string | null | undefined): string {
  const trimmed = text?.trim();
  if (!trimmed) {
    throw new ChatModelFailed("empty response");
  }
  return trimmed;
}
