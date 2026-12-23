import { describe, expect, it } from "vitest";
import { InvalidMessageText } from "../../src/domain/invalid_message_text.js";
import { MessageText } from "../../src/domain/message_text.js";

describe("MessageText", () => {
  it("trims surrounding whitespace", () => {
    expect(MessageText.from("  hola  ").value).toBe("hola");
  });

  it("rejects blank text", () => {
    expect(() => MessageText.from("   ")).toThrow(InvalidMessageText);
  });

  it("rejects text over the maximum length", () => {
    expect(() => MessageText.from("a".repeat(70_000))).toThrow(InvalidMessageText);
  });
});
