/** Cómo avisó el cliente un pago que él mismo anotó. Los pagos que anota la dueña no tienen origen (null). */
export enum PaymentEvidence {
  // Mandó la imagen del comprobante.
  RECEIPT = "receipt",
  // Solo lo dijo («ya te pagué, ref 3816»): cuenta como verdad hasta que la dueña diga que no llegó.
  CUSTOMER_WORD = "customer_word",
}
