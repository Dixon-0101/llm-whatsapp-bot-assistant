/** Base de los errores del dominio: permite distinguirlos de los errores técnicos. */
export abstract class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
