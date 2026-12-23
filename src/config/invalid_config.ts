/** Una variable de entorno tiene un valor inválido. */
export class InvalidConfig extends Error {
  constructor(variable: string, reason: string) {
    super(`Invalid config ${variable}: ${reason}`);
    this.name = new.target.name;
  }
}
