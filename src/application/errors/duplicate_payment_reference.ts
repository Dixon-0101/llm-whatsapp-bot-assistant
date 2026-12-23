/** Ya se registró un pago con esa referencia (el mismo comprobante enviado de nuevo). */
export class DuplicatePaymentReference extends Error {
  constructor(readonly reference: string) {
    super("A payment with this reference was already recorded");
    this.name = new.target.name;
  }
}
