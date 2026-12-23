import { describe, expect, it } from "vitest";
import { ReplyService } from "../../src/application/reply/reply_service.js";
import { TemplateReply } from "../../src/application/reply/template_reply.js";
import { Intent } from "../../src/domain/intent.js";
import { MessageText } from "../../src/domain/message_text.js";
import { FixedIntentClassifier } from "../fakes/fixed_intent_classifier.js";
import { makeIncomingMessage, TEST_CHAT } from "../support/make_incoming_message.js";

const greeting = new TemplateReply(MessageText.from("greeting text"));
const fallback = new TemplateReply(MessageText.from("fallback text"));
const buildService = (intent: Intent) =>
  new ReplyService(new FixedIntentClassifier(intent), new Map([[Intent.GREETING, greeting]]), fallback);

describe("ReplyService", () => {
  it("uses the strategy registered for the intent", async () => {
    const reply = await buildService(Intent.GREETING).buildReply(makeIncomingMessage());
    expect(reply.text.value).toBe("greeting text");
  });

  it("uses the fallback when the intent has no strategy", async () => {
    const reply = await buildService(Intent.UNKNOWN).buildReply(makeIncomingMessage());
    expect(reply.text.value).toBe("fallback text");
  });

  it("replies to the same chat the message came from", async () => {
    const reply = await buildService(Intent.GREETING).buildReply(makeIncomingMessage());
    expect(reply.chatId.value).toBe(TEST_CHAT);
  });
});
