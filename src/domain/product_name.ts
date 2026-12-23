import { nameKey, tidyName } from "./display_name.js";
import { InvalidProductName } from "./invalid_product_name.js";

const MIN_LENGTH = 2;
const MAX_LENGTH = 80;

/** Nombre de un producto del catálogo. Se compara sin mayúsculas, tildes ni espacios de más. */
export class ProductName {
  private constructor(readonly value: string) {}

  static from(raw: string): ProductName {
    const value = tidyName(raw);
    if (value.length < MIN_LENGTH || value.length > MAX_LENGTH) {
      throw new InvalidProductName();
    }
    return new ProductName(value);
  }

  get key(): string {
    return nameKey(this.value);
  }

  /**
   * Claves con que se busca el producto, la exacta primero: cada palabra también en singular o en plural
   * («cuadernos» encuentra «Cuaderno»; «cuaderno», «Cuadernos»). Las palabras cortas («de», «con»)
   * no cambian. Con nombres muy largos se limita a cambiar todas las palabras a la vez.
   */
  get lookupKeys(): string[] {
    const options = this.key.split(" ").map(wordForms);
    const total = options.reduce((product, forms) => product * forms.length, 1);
    const combinations = total <= MAX_LOOKUP_KEYS
      ? options.reduce<string[][]>((partial, forms) => partial.flatMap((words) => forms.map((form) => [...words, form])), [[]])
      : [0, 1, 2, 3].map((index) => options.map((forms) => forms[Math.min(index, forms.length - 1)]));
    return [...new Set(combinations.map((words) => words.join(" ")))];
  }
}

const MAX_LOOKUP_KEYS = 64;
const MIN_INFLECTED_LENGTH = 4;

// La palabra tal cual primero, luego sin «es», sin «s» y con «s».
function wordForms(word: string): string[] {
  if (word.length < MIN_INFLECTED_LENGTH) {
    return [word];
  }
  const forms = word.endsWith("s")
    ? [word, ...(word.endsWith("es") ? [word.slice(0, -2)] : []), word.slice(0, -1)]
    : [word, `${word}s`];
  return [...new Set(forms)];
}
