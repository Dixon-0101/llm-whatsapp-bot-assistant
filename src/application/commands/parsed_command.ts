import type { CommandName } from "./command_name.js";

export interface ParsedCommand {
  readonly name: CommandName;
  readonly args: readonly string[];
}
