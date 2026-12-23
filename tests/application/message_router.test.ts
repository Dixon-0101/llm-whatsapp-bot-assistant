import { describe, expect, it } from "vitest";
import type { ReplyBuilder } from "../../src/application/reply/reply_builder.js";
import { MessageRouter } from "../../src/application/reply/message_router.js";
import { MessageText } from "../../src/domain/message_text.js";
import { OutgoingMessage } from "../../src/domain/outgoing_message.js";
import { PhoneNumber } from "../../src/domain/phone_number.js";
import { ConfiguredOwnerDirectory } from "../../src/infrastructure/owners/configured_owner_directory.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

const fixed = (text: string): ReplyBuilder => ({
  buildReply: async (message) => new OutgoingMessage(message.chatId, MessageText.from(text)),
});
const router = new MessageRouter(
  new ConfiguredOwnerDirectory([{ phone: PhoneNumber.fromInternational("584140000001"), name: null }]),
  fixed("owner"),
  fixed("customer"),
);

describe("MessageRouter", () => {
  it("sends the owner's messages to the commands", async () => {
    const reply = await router.buildReply(makeIncomingMessage("deudas", "M1", "584140000001"));
    expect(reply.text.value).toBe("owner");
  });

  it("sends everybody else to the customer replies", async () => {
    const reply = await router.buildReply(makeIncomingMessage("hola", "M2", "584241112233"));
    expect(reply.text.value).toBe("customer");
  });
});
