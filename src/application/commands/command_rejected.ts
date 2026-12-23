/** El comando no se puede cumplir; `reply` es el texto que se le muestra a la dueña. */
export class CommandRejected extends Error {
  constructor(readonly reply: string) {
    super("Command rejected");
    this.name = new.target.name;
  }
}
