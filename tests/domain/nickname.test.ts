import { describe, expect, it } from "vitest";
import { InvalidNickname } from "../../src/domain/invalid_nickname.js";
import { Nickname } from "../../src/domain/nickname.js";

describe("Nickname", () => {
  it("compares without case or accents", () => {
    expect(Nickname.from("María").key).toBe(Nickname.from("maria").key);
  });

  it("keeps the original spelling for display", () => {
    expect(Nickname.from(" María ").value).toBe("María");
  });

  it.each(["", "Maria Perez", "x".repeat(41)])("rejects %j", (raw) => {
    expect(() => Nickname.from(raw)).toThrow(InvalidNickname);
  });
});
