import { describe, expect, it, vi } from "vitest";
import type { AgentTool } from "../../src/application/agent/agent_tool.js";
import { ChatModelFailed } from "../../src/application/agent/chat_model_failed.js";
import { ChatRole } from "../../src/application/agent/chat_role.js";
import { ToolBox } from "../../src/application/agent/tool_box.js";
import { OpenAiCompatibleChatModel } from "../../src/infrastructure/ai/openai_compatible_chat_model.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

const SETTINGS = { baseUrl: "http://127.0.0.1:20128/v1", apiKey: "TEST-KEY", model: "auto", timeoutMs: 5000, retryAttempts: 3 };
const echoTool: AgentTool = {
  definition: { name: "echo", description: "Echo", parameters: { type: "object", properties: { value: { type: "string" } } } },
  changesData: false,
  execute: async (args) => ({ echoed: args.value }),
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const answer = (content: string | null, extra: Record<string, unknown> = {}) =>
  json({ choices: [{ message: { role: "assistant", content, ...extra } }], usage: { prompt_tokens: 100, completion_tokens: 10, prompt_cache_hit_tokens: 60 } });

function setUp(responses: Response[]) {
  const fetchFn = vi.fn(async () => responses.shift() ?? json({}, 500));
  const logger = new SilentLogger();
  const model = new OpenAiCompatibleChatModel(SETTINGS, logger, fetchFn as unknown as typeof fetch, async () => {});
  const body = (call: number) => JSON.parse(((fetchFn.mock.calls[call] as unknown as [string, RequestInit])[1].body) as string);
  return { model, fetchFn, logger, body };
}
const request = (images: { data: Uint8Array; mimeType: string }[] = []) => ({
  systemPrompt: "SYSTEM",
  history: [{ role: ChatRole.USER, text: "antes" }, { role: ChatRole.ASSISTANT, text: "respuesta previa" }],
  userMessage: "ahora",
  images,
  tools: new ToolBox([echoTool], makeIncomingMessage("ahora")),
});

describe("OpenAiCompatibleChatModel", () => {
  it("sends system prompt, history and tools in the OpenAI format with the key, and returns the text", async () => {
    const { model, fetchFn, body } = setUp([answer(" Hola 👋 ")]);

    expect(await model.reply(request())).toBe("Hola 👋");

    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:20128/v1/chat/completions");
    expect(init.headers).toMatchObject({ Authorization: "Bearer TEST-KEY" });
    expect(body(0)).toMatchObject({
      model: "auto",
      messages: [
        { role: "system", content: "SYSTEM" },
        { role: "user", content: "antes" },
        { role: "assistant", content: "respuesta previa" },
        { role: "user", content: "ahora" },
      ],
      tools: [{ type: "function", function: { name: "echo", description: "Echo", parameters: echoTool.definition.parameters } }],
    });
  });

  it("omits the Authorization header when the router runs without a key", async () => {
    const fetchFn = vi.fn(async () => answer("Hola"));
    const model = new OpenAiCompatibleChatModel({ ...SETTINGS, apiKey: null }, new SilentLogger(),
      fetchFn as unknown as typeof fetch, async () => {});

    expect(await model.reply(request())).toBe("Hola");
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("sends images as data URLs after the text (it reads receipts)", async () => {
    const { model, body } = setUp([answer("Recibido")]);

    await model.reply(request([{ data: new Uint8Array([1, 2, 3]), mimeType: "image/jpeg" }]));

    expect(body(0).messages.at(-1)).toEqual({ role: "user", content: [
      { type: "text", text: "ahora" },
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,AQID" } },
    ] });
  });

  it("runs the requested tools, sends back the model turn (with its reasoning) and each result, then answers", async () => {
    const call = { id: "c1", type: "function", function: { name: "echo", arguments: "{\"value\":\"x\"}" } };
    const { model, body, logger } = setUp([answer(null, { tool_calls: [call], reasoning_content: "pienso" }), answer("Listo")]);

    expect(await model.reply(request())).toBe("Listo");

    expect(body(1).messages.slice(-2)).toEqual([
      { role: "assistant", content: null, tool_calls: [call], reasoning_content: "pienso" },
      { role: "tool", tool_call_id: "c1", content: "{\"echoed\":\"x\"}" },
    ]);
    expect(logger.entries).toContainEqual({ level: "info", message: "AI usage",
      context: { provider: "llm", model: "auto", rounds: 2, input: 200, cached: 120, output: 20 } });
  });

  it("counts OpenAI-style cached tokens from prompt_tokens_details", async () => {
    const { model, logger } = setUp([json({
      choices: [{ message: { role: "assistant", content: "ok" } }],
      usage: { prompt_tokens: 90, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 40 } },
    })]);

    await model.reply(request());

    expect(logger.entries).toContainEqual({ level: "info", message: "AI usage",
      context: { provider: "llm", model: "auto", rounds: 1, input: 90, cached: 40, output: 5 } });
  });

  it("retries 429/5xx a few times, then fails with only the status (no request data)", async () => {
    const { model, fetchFn } = setUp([json({}, 503), answer("ok")]);
    expect(await model.reply(request())).toBe("ok");
    expect(fetchFn).toHaveBeenCalledTimes(2);

    const failing = setUp([json({}, 429), json({}, 429), json({}, 429)]);
    await expect(failing.model.reply(request())).rejects.toThrow("LLM API status 429");
    expect(failing.fetchFn).toHaveBeenCalledTimes(3);

    const rejected = setUp([json({ error: { message: "secret stuff" } }, 400)]);
    await expect(rejected.model.reply(request())).rejects.toThrow(new ChatModelFailed("LLM API status 400"));
    expect(rejected.fetchFn).toHaveBeenCalledTimes(1);
  });

  it("after tools, asks once more when the answer is empty", async () => {
    const call = { id: "c1", type: "function", function: { name: "echo", arguments: "{}" } };
    const { model, body } = setUp([answer(null, { tool_calls: [call] }), answer(""), answer("¡Listo!")]);

    expect(await model.reply(request())).toBe("¡Listo!");
    expect(body(2).messages.at(-1)).toEqual({ role: "user", content: "(Now answer the person with one short message about what was done.)" });
  });
});
