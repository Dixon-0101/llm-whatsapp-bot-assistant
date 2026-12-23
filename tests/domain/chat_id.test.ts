import { describe, expect, it } from "vitest";
import { ChatId } from "../../src/domain/chat_id.js";
import { InvalidChatId } from "../../src/domain/invalid_chat_id.js";

describe("ChatId", () => {
  it("accepts phone and lid jids", () => {
    expect(ChatId.from("584121234567@s.whatsapp.net").value).toBe("584121234567@s.whatsapp.net");
    expect(ChatId.from("123456789012345@lid").value).toBe("123456789012345@lid");
  });

  it("rejects values that are not jids", () => {
    expect(() => ChatId.from("584121234567")).toThrow(InvalidChatId);
    expect(() => ChatId.from("")).toThrow(InvalidChatId);
  });

  it("masks the id for logs", () => {
    expect(ChatId.from("584121234567@s.whatsapp.net").masked()).toBe("***4567@s.whatsapp.net");
  });

  it("compares by value", () => {
    expect(ChatId.from("1@lid").equals(ChatId.from("1@lid"))).toBe(true);
    expect(ChatId.from("1@lid").equals(ChatId.from("2@lid"))).toBe(false);
  });
});

describe("ChatId.toPhone", () => {
  it("returns the phone of a phone chat, ignoring the device suffix", () => {
    expect(ChatId.from("584121234567:3@s.whatsapp.net").toPhone()?.digits).toBe("584121234567");
  });

  it("returns null for lids and groups", () => {
    expect(ChatId.from("123456789012345@lid").toPhone()).toBeNull();
    expect(ChatId.from("123-456@g.us").toPhone()).toBeNull();
  });
});
