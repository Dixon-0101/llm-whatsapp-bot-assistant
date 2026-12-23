/** No se pudo entregar una alerta. El mensaje nunca incluye tokens ni URLs con secretos. */
export class NotificationFailed extends Error {
  constructor(reason: string) {
    super(`Notification failed: ${reason}`);
    this.name = new.target.name;
  }
}
