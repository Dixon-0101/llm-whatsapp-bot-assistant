import { DomainError } from "../../domain/domain_error.js";
import { renderTemplate } from "../text/render_template.js";
import type { CommandInput } from "./command_input.js";
import { CommandRejected } from "./command_rejected.js";
import type { OwnerCommand } from "./owner_command.js";

/** Ejecuta un comando y convierte los errores esperables (datos mal escritos, cliente desconocido) en texto. */
export class CommandRunner {
  constructor(private readonly invalidInputTemplate: string) {}

  async run(command: OwnerCommand, input: CommandInput): Promise<string> {
    try {
      return await command.execute(input);
    } catch (error) {
      if (error instanceof CommandRejected) {
        return error.reply;
      }
      if (error instanceof DomainError) {
        return renderTemplate(this.invalidInputTemplate, { usage: command.usage });
      }
      throw error;
    }
  }
}
