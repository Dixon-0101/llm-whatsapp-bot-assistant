import { describe, expect, it } from "vitest";
import { KeywordIntentClassifier } from "../../src/application/intent/keyword_intent_classifier.js";
import { INTENT_KEYWORDS } from "../../src/config/intent_keywords.js";
import { Intent } from "../../src/domain/intent.js";
import { MessageText } from "../../src/domain/message_text.js";

const classifier = new KeywordIntentClassifier(INTENT_KEYWORDS);
const classify = (text: string) => classifier.classify(MessageText.from(text));

describe("KeywordIntentClassifier", () => {
  it("detects a greeting ignoring case and punctuation", () => {
    expect(classify("¡HOLA!")).toBe(Intent.GREETING);
  });

  it("ignores accents in keywords and messages", () => {
    expect(classify("quiero ver el menú")).toBe(Intent.HELP);
  });

  it("prefers help over greeting when both appear", () => {
    expect(classify("hola, necesito ayuda")).toBe(Intent.HELP);
  });

  it("does not match keywords inside other words", () => {
    expect(classify("holanda")).toBe(Intent.UNKNOWN);
  });

  it("returns unknown when nothing matches", () => {
    expect(classify("cuánto cuesta el envío")).toBe(Intent.UNKNOWN);
  });
});
