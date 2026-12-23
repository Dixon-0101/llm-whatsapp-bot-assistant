import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { OwnerDirectory } from "../ports/owner_directory.js";
import type { ReplyBuilder } from "./reply_builder.js";

/** Los mensajes de la dueña van a los comandos; los demás, a las respuestas para clientes. */
export class MessageRouter implements ReplyBuilder {
  constructor(
    private readonly owners: OwnerDirectory,
    private readonly ownerCommands: ReplyBuilder,
    private readonly customerReplies: ReplyBuilder,
  ) {}

  buildReply(message: IncomingMessage): Promise<OutgoingMessage> {
    const target = this.owners.isOwner(message.senderPhone) ? this.ownerCommands : this.customerReplies;
    return target.buildReply(message);
  }
}
