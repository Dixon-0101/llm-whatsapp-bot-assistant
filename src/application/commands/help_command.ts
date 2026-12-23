import type { OwnerCommand } from "./owner_command.js";

/** "ayuda": lista de comandos. También es la respuesta cuando la dueña escribe algo que no es un comando. */
export class HelpCommand implements OwnerCommand {
  constructor(private readonly helpText: string) {}

  get usage(): string {
    return this.helpText;
  }

  async execute(): Promise<string> {
    return this.helpText;
  }
}
