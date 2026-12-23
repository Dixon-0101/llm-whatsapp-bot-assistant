import { Intent } from "../../domain/intent.js";
import type { MessageText } from "../../domain/message_text.js";
import type { IntentClassifier } from "./intent_classifier.js";

const WORD_SEPARATOR = /[^\p{L}\p{N}]+/u;
const DIACRITICS = /\p{M}/gu;

/**
 * Clasifica por palabras clave, sin distinguir mayúsculas ni tildes.
 * Gana la primera intención (en el orden del mapa) que tenga alguna palabra en el mensaje.
 */
export class KeywordIntentClassifier implements IntentClassifier {
  private readonly keywords: ReadonlyMap<Intent, ReadonlySet<string>>;

  constructor(keywords: ReadonlyMap<Intent, readonly string[]>) {
    this.keywords = new Map(
      [...keywords].map(([intent, words]) => [intent, new Set(words.map(normalize))]),
    );
  }

  classify(text: MessageText): Intent {
    const words = tokenize(text.value);
    for (const [intent, keywords] of this.keywords) {
      if (words.some((word) => keywords.has(word))) {
        return intent;
      }
    }
    return Intent.UNKNOWN;
  }
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
}

function tokenize(text: string): string[] {
  return normalize(text).split(WORD_SEPARATOR).filter(Boolean);
}
