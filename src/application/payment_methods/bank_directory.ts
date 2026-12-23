import { nameKey } from "../../domain/display_name.js";

const IGNORED_WORDS = /\b(banco|bank|universal|c\.?a\.?|s\.?a\.?)\b/g;
const NOT_ALPHANUMERIC = /[^a-z0-9%]/g;
const CODE = /^\d{4}$/;

export interface BankEntry {
  readonly code: string;
  readonly name: string;
  readonly aliases: readonly string[];
}

/** Banco reconocido (nombre para mostrar y código), o por qué no se pudo. */
export type BankResolution =
  | { readonly kind: "found"; readonly name: string; readonly code: string }
  | { readonly kind: "unknown" }
  | { readonly kind: "mismatch"; readonly name: string; readonly code: string; readonly codeBelongsTo: string | null };

/**
 * Reconoce un banco venezolano por nombre («banco de venezuela», «bdv», «Banesco») o por código («0134») y devuelve
 * su nombre y su código oficiales, para que la dueña no tenga que saberse el código y nunca quede uno equivocado.
 */
export class BankDirectory {
  private readonly byKey = new Map<string, BankEntry>();
  private readonly byCode = new Map<string, BankEntry>();

  constructor(entries: readonly BankEntry[] = []) {
    this.load(entries);
  }

  /** Reemplaza la lista (en producción se lee de la base al arrancar, después de las migraciones). */
  load(entries: readonly BankEntry[]): void {
    this.byKey.clear();
    this.byCode.clear();
    for (const entry of entries) {
      this.byCode.set(entry.code, entry);
      [entry.name, ...entry.aliases].forEach((alias) => this.byKey.set(normalize(alias), entry));
    }
  }

  resolve(name: string | null, code: string | null): BankResolution {
    const byName = name ? this.byKey.get(normalize(name)) ?? null : null;
    const byCode = code && CODE.test(code) ? this.byCode.get(code) ?? null : null;
    if (byName && code && byName.code !== code) {
      return { kind: "mismatch", name: byName.name, code: byName.code, codeBelongsTo: byCode?.name ?? null };
    }
    const entry = byName ?? (name ? null : byCode);
    return entry ? { kind: "found", name: entry.name, code: entry.code } : { kind: "unknown" };
  }
}

function normalize(value: string): string {
  return nameKey(value).replace(IGNORED_WORDS, " ").replace(NOT_ALPHANUMERIC, "");
}
