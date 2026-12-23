import type { BolivarRate } from "../../domain/bolivar_rate.js";

export interface DatedBolivarRate {
  readonly rate: BolivarRate;
  // «Fecha Valor» del BCV de esa tasa (AAAA-MM-DD).
  readonly valueDate: string;
}
