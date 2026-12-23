import { describe, expect, it } from "vitest";
import { CommandName } from "../../src/application/commands/command_name.js";
import { CommandParser } from "../../src/application/commands/command_parser.js";
import { COMMAND_KEYWORDS } from "../../src/config/command_keywords.js";
import { MessageText } from "../../src/domain/message_text.js";

const parser = new CommandParser(COMMAND_KEYWORDS);
const parse = (text: string) => parser.parse(MessageText.from(text));

describe("CommandParser", () => {
  it("splits the command and its arguments", () => {
    expect(parse("venta Maria 15 usd productos")).toEqual({
      name: CommandName.RECORD_SALE,
      args: ["Maria", "15", "usd", "productos"],
    });
  });

  it("ignores case, accents and extra spaces", () => {
    expect(parse("  VENDÍ   Maria  15 ")?.name).toBe(CommandName.RECORD_SALE);
  });

  it("returns null for text that is not a command", () => {
    expect(parse("hola, cómo vas")).toBeNull();
  });
});
