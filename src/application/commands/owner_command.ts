import type { CommandInput } from "./command_input.js";

/** Un comando de la dueña (patrón Strategy). Devuelve el texto de respuesta para ella. */
export interface OwnerCommand {
  execute(input: CommandInput): Promise<string>;
  /** Cómo se usa, para mostrarlo si los datos vienen mal. */
  readonly usage: string;
}
