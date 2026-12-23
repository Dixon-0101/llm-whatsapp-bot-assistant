import type { ChatRequest } from "./chat_request.js";

/**
 * Modelo de lenguaje con herramientas (hoy LLM). Conversa, ejecuta las herramientas que pida
 * a través de la `ToolBox` y devuelve el texto final para el usuario.
 * Lanza `ChatModelFailed` si no logra una respuesta.
 */
export interface ChatModel {
  reply(request: ChatRequest): Promise<string>;
}
