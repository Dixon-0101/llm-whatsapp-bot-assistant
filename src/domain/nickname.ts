import { InvalidNickname } from "./invalid_nickname.js";

const MAX_LENGTH = 40;
const WHITESPACE = /\s/;
const DIACRITICS = /\p{M}/gu;

/**
 * Apodo con el que la dueña nombra a un cliente en los comandos ("venta Maria 15").
 * Una sola palabra, para que el comando no sea ambiguo. Se compara sin mayúsculas ni tildes.
 */
export class Nickname {
  private constructor(readonly value: string) {}

  static from(raw: string): Nickname {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      throw new InvalidNickname("empty");
    }
    if (WHITESPACE.test(trimmed)) {
      throw new InvalidNickname("must be a single word");
    }
    if (trimmed.length > MAX_LENGTH) {
      throw new InvalidNickname("too long");
    }
    return new Nickname(trimmed);
  }

  /** Clave de búsqueda: "María" y "maria" son el mismo cliente. */
  get key(): string {
    return this.value.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
  }
}
