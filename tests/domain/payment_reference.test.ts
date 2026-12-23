import { describe, expect, it } from "vitest";
import { InvalidPaymentReference } from "../../src/domain/invalid_payment_reference.js";
import { PaymentReference } from "../../src/domain/payment_reference.js";

describe("PaymentReference", () => {
  it.each([["000444555666", "000444555666"], ["0004 4455-5666", "000444555666"], ["ab12.cd34", "AB12CD34"]])(
    "normalizes %s", (raw, value) => {
      expect(PaymentReference.from(raw).value).toBe(value);
    },
  );

  it.each(["", "12", "?", "x".repeat(31)])("rejects %j", (raw) => {
    expect(() => PaymentReference.from(raw)).toThrow(InvalidPaymentReference);
  });
});
