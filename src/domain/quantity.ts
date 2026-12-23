import { InvalidQuantity } from "./invalid_quantity.js";

// Un tope razonable para un comercio pequeño: evita errores de tipeo como "1000000 productos".
const MAX_UNITS = 100_000;

/** Cantidad de unidades: un entero de 0 en adelante. */
export function parseUnits(value: unknown, { allowZero }: { allowZero: boolean }): number {
  const units = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isInteger(units) || units > MAX_UNITS) {
    throw new InvalidQuantity("must be a whole number");
  }
  if (units < 0 || (!allowZero && units === 0)) {
    throw new InvalidQuantity(allowZero ? "cannot be negative" : "must be at least 1");
  }
  return units;
}
