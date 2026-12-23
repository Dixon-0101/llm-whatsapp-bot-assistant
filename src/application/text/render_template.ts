const PLACEHOLDER = /\{(\w+)\}/g;

/** Reemplaza `{clave}` por su valor. Una clave sin valor queda tal cual, para que el error se note. */
export function renderTemplate(template: string, params: Readonly<Record<string, string>>): string {
  return template.replace(PLACEHOLDER, (match, key: string) => params[key] ?? match);
}
