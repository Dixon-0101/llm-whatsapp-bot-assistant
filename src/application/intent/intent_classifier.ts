import type { Intent } from "../../domain/intent.js";
import type { MessageText } from "../../domain/message_text.js";

/** Decide la intención de un mensaje. Hoy por palabras clave; mañana podría ser una IA. */
export interface IntentClassifier {
  classify(text: MessageText): Intent;
}
