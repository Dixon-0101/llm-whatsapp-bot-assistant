import { CommandName } from "../application/commands/command_name.js";

/** Palabras con las que la dueña llama a cada comando (sin importar mayúsculas ni tildes). */
export const COMMAND_KEYWORDS: ReadonlyMap<string, CommandName> = new Map([
  ["cliente", CommandName.REGISTER_CUSTOMER],
  ["venta", CommandName.RECORD_SALE],
  ["vendi", CommandName.RECORD_SALE],
  ["abono", CommandName.RECORD_PAYMENT],
  ["pago", CommandName.RECORD_PAYMENT],
  ["anular", CommandName.REVERSE_PAYMENT],
  ["anula", CommandName.REVERSE_PAYMENT],
  ["restaurar", CommandName.RESTORE_PAYMENT],
  ["restaura", CommandName.RESTORE_PAYMENT],
  ["confirmar", CommandName.CONFIRM_PAYMENTS],
  ["confirma", CommandName.CONFIRM_PAYMENTS],
  ["pendientes", CommandName.PENDING_PAYMENTS],
  ["deuda", CommandName.SHOW_DEBT],
  ["saldo", CommandName.SHOW_DEBT],
  ["deudas", CommandName.LIST_DEBTS],
  ["ayuda", CommandName.HELP],
  ["comandos", CommandName.HELP],
]);
