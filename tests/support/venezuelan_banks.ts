import type { BankEntry } from "../../src/application/payment_methods/bank_directory.js";

/**
 * Copia de prueba de la lista que siembra la migración 012 (en producción los bancos se leen de la base).
 *
 * Bancos de Venezuela con su código (lista de referencia). `name` es cómo se muestra; `aliases`, otras
 * formas en que la dueña lo puede decir (se comparan sin mayúsculas, tildes ni la palabra «banco»).
 */
export const VENEZUELAN_BANKS: readonly BankEntry[] = [
  { code: "0102", name: "Venezuela", aliases: ["Banco de Venezuela", "BDV"] },
  { code: "0104", name: "Venezolano de Crédito", aliases: ["Banco Venezolano de Crédito", "BVC"] },
  { code: "0105", name: "Mercantil", aliases: ["Banco Mercantil"] },
  { code: "0108", name: "Provincial", aliases: ["BBVA Provincial", "BBVA"] },
  { code: "0114", name: "Bancaribe", aliases: [] },
  { code: "0115", name: "Exterior", aliases: ["Banco Exterior"] },
  { code: "0128", name: "Caroní", aliases: ["Banco Caroní"] },
  { code: "0134", name: "Banesco", aliases: [] },
  { code: "0137", name: "Sofitasa", aliases: ["Banco Sofitasa"] },
  { code: "0138", name: "Plaza", aliases: ["Banco Plaza"] },
  { code: "0146", name: "Bangente", aliases: [] },
  { code: "0151", name: "Fondo Común", aliases: ["Banco Fondo Común", "BFC"] },
  { code: "0156", name: "100% Banco", aliases: ["100 Banco", "Cien por ciento Banco"] },
  { code: "0157", name: "DelSur", aliases: ["Del Sur", "DelSur Banco Universal"] },
  { code: "0163", name: "Banco del Tesoro", aliases: ["Tesoro", "Del Tesoro"] },
  { code: "0168", name: "Bancrecer", aliases: [] },
  { code: "0169", name: "R4", aliases: ["R4 Banco Microfinanciero"] },
  { code: "0171", name: "Activo", aliases: ["Banco Activo"] },
  { code: "0172", name: "Bancamiga", aliases: ["Bancamiga Banco Universal"] },
  { code: "0173", name: "BID", aliases: ["Banco Internacional de Desarrollo", "Internacional de Desarrollo"] },
  { code: "0174", name: "Banplus", aliases: [] },
  { code: "0175", name: "Banco Digital de los Trabajadores", aliases: ["Digital de los Trabajadores", "BDT", "Bicentenario"] },
  { code: "0177", name: "Banfanb", aliases: [] },
  { code: "0178", name: "N58", aliases: ["N58 Banco Digital"] },
  { code: "0191", name: "BNC", aliases: ["Banco Nacional de Crédito", "Nacional de Crédito"] },
];
