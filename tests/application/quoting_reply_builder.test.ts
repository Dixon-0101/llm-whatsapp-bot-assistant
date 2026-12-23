import { describe, expect, it } from "vitest";
import { AlwaysQuotePolicy } from "../../src/application/reply/always_quote_policy.js";
import { AutoQuotePolicy } from "../../src/application/reply/auto_quote_policy.js";
import { NeverQuotePolicy } from "../../src/application/reply/never_quote_policy.js";
import type { QuotePolicy } from "../../src/application/reply/quote_policy.js";
import { QuotingReplyBuilder } from "../../src/application/reply/quoting_reply_builder.js";
import { IncomingMessage } from "../../src/domain/incoming_message.js";
import { MessageText } from "../../src/domain/message_text.js";
import { OutgoingMessage } from "../../src/domain/outgoing_message.js";
import { FakeConversationHistory } from "../fakes/fake_conversation_history.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

const inner = { buildReply: async (message: IncomingMessage) => new OutgoingMessage(message.chatId, MessageText.from("respuesta")) };
const reply = (policy: QuotePolicy, message = makeIncomingMessage("hola")) =>
  new QuotingReplyBuilder(inner, policy).buildReply(message);

describe("QuotingReplyBuilder", () => {
  it("quotes the original message when the policy says so", async () => {
    const message = makeIncomingMessage("¿cuánto debo?", "Q-1");
    const result = await reply(new AlwaysQuotePolicy(), message);
    expect(result.replyTo).toBe(message);
    expect(result.text.value).toBe("respuesta");
  });

  it("sends a plain reply otherwise", async () => {
    expect((await reply(new NeverQuotePolicy())).replyTo).toBeNull();
  });
});

describe("AutoQuotePolicy", () => {
  it("does not quote a lone message in a one-to-one chat", async () => {
    expect(await new AutoQuotePolicy(new FakeConversationHistory([], false)).shouldQuote(makeIncomingMessage("hola"))).toBe(false);
  });

  it("quotes when the person already sent another message", async () => {
    expect(await new AutoQuotePolicy(new FakeConversationHistory([], true)).shouldQuote(makeIncomingMessage("hola"))).toBe(true);
  });

  it("quotes when the person replied quoting a message, to keep the thread", async () => {
    const base = makeIncomingMessage("¿y esto?");
    const quoting = new IncomingMessage({ ...base, isReply: true, quotedText: "saldo" });
    expect(await new AutoQuotePolicy(new FakeConversationHistory([], false)).shouldQuote(quoting)).toBe(true);
  });
});
