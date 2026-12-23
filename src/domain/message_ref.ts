/**
 * Referencia opaca a un mensaje ya enviado (para fijarlo o desfijarlo después).
 * El contenido lo define el proveedor de mensajería; el dominio no lo interpreta.
 */
export class MessageRef {
  constructor(readonly value: string) {}
}
