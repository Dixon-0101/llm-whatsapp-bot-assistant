/** El envío no llegó a salir (p. ej. sin conexión): es seguro afirmar que el cliente no lo recibió. */
export class MessageNotSent extends Error {
  constructor(reason: string) {
    super(`Message not sent: ${reason}`);
    this.name = new.target.name;
  }
}
