import type { ImageAttachment } from "../../domain/image_attachment.js";
import type { ChatTurn } from "./chat_turn.js";
import type { ToolBox } from "./tool_box.js";

export interface ChatRequest {
  readonly systemPrompt: string;
  readonly history: readonly ChatTurn[];
  readonly userMessage: string;
  // Imágenes del mensaje actual (p. ej. un comprobante); las de mensajes anteriores no se reenvían.
  readonly images: readonly ImageAttachment[];
  readonly tools: ToolBox;
}
