const SPACES = /\s+/g;
const DIACRITICS = /\p{M}/gu;

/** Quita espacios de más: «  Pago   Móvil » → «Pago Móvil». */
export function tidyName(raw: string): string {
  return raw.trim().replace(SPACES, " ");
}

/** Clave para comparar nombres sin mayúsculas ni tildes. */
export function nameKey(value: string): string {
  return value.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
}
