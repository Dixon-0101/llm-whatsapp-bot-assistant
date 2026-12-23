import type { ChatRole } from "./chat_role.js";

/** Un mensaje anterior de la conversación, para darle contexto al modelo. */
export interface ChatTurn {
  readonly role: ChatRole;
  readonly text: string;
}
