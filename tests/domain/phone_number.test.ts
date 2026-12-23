import { describe, expect, it } from "vitest";
import { InvalidPhoneNumber } from "../../src/domain/invalid_phone_number.js";
import { PhoneNumber } from "../../src/domain/phone_number.js";

describe("PhoneNumber", () => {
  it.each([
    ["04121234567", "584121234567"],
    ["0412-123.45.67", "584121234567"],
    ["4121234567", "584121234567"],
    ["+58 412 1234567", "584121234567"],
    ["584121234567", "584121234567"],
    ["+1 305 555 0101", "13055550101"],
  ])("normalizes %s to %s", (raw, digits) => {
    expect(PhoneNumber.parse(raw, "58").digits).toBe(digits);
  });

  it.each(["123", "abc", "0412123", "+58 412 1234 5678 9999"])("rejects %s", (raw) => {
    expect(() => PhoneNumber.parse(raw, "58")).toThrow(InvalidPhoneNumber);
  });

  it("builds the whatsapp jid and a masked version", () => {
    const phone = PhoneNumber.parse("04121234567", "58");
    expect(phone.toWhatsAppJid()).toBe("584121234567@s.whatsapp.net");
    expect(phone.masked()).toBe("…4567");
  });
});
