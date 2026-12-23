/** Comandos que la dueña puede darle al bot. Las palabras que los activan están en `config/`. */
export enum CommandName {
  REGISTER_CUSTOMER = "register_customer",
  RECORD_SALE = "record_sale",
  RECORD_PAYMENT = "record_payment",
  REVERSE_PAYMENT = "reverse_payment",
  RESTORE_PAYMENT = "restore_payment",
  CONFIRM_PAYMENTS = "confirm_payments",
  PENDING_PAYMENTS = "pending_payments",
  SHOW_DEBT = "show_debt",
  LIST_DEBTS = "list_debts",
  HELP = "help",
}
