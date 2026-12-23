import type { MessageText } from "../../domain/message_text.js";
import type { CommandName } from "./command_name.js";
import type { ParsedCommand } from "./parsed_command.js";

const WHITESPACE = /\s+/;
const DIACRITICS = /\p{M}/gu;

/** Separa "venta Maria 15 usd productos" en comando (`RECORD_SALE`) y argumentos. */
export class CommandParser {
  private readonly keywords: ReadonlyMap<string, CommandName>;

  constructor(keywords: ReadonlyMap<string, CommandName>) {
    this.keywords = new Map([...keywords].map(([word, name]) => [normalize(word), name]));
  }

  /** Devuelve `null` si la primera palabra no es un comando conocido. */
  parse(text: MessageText): ParsedCommand | null {
    const [first, ...args] = text.value.split(WHITESPACE);
    const name = this.keywords.get(normalize(first));
    return name ? { name, args } : null;
  }
}

function normalize(word: string): string {
  return word.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
}
