import { afterEach, describe, expect, it, vi } from "vitest";
import { MessageNotSent } from "../../src/application/errors/message_not_sent.js";
import { EventName } from "../../src/application/events/event_name.js";
import { IncomingMessageHandler } from "../../src/application/incoming_message_handler.js";
import type { MessageSender } from "../../src/application/ports/message_sender.js";
import { ReplyOutcome } from "../../src/application/reply/reply_outcome.js";
import { ReplyService } from "../../src/application/reply/reply_service.js";
import { TemplateReply } from "../../src/application/reply/template_reply.js";
import { Intent } from "../../src/domain/intent.js";
import { MessageText } from "../../src/domain/message_text.js";
import { InMemoryEventBus } from "../../src/infrastructure/events/in_memory_event_bus.js";
import { FixedIntentClassifier } from "../fakes/fixed_intent_classifier.js";
import { ImmediatePacer } from "../fakes/immediate_pacer.js";
import { InMemoryMessageLog } from "../fakes/in_memory_message_log.js";
import { RecordingChatActivity } from "../fakes/recording_chat_activity.js";
import { RecordingMessageSender } from "../fakes/recording_message_sender.js";
import { TypingIndicator } from "../../src/application/reply/typing_indicator.js";
import type { OutgoingMessage } from "../../src/domain/outgoing_message.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { ThrowingMessageSender } from "../fakes/throwing_message_sender.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

function buildHandler(sender: MessageSender, activity = new RecordingChatActivity()) {
  const logger = new SilentLogger();
  const events = new InMemoryEventBus(logger);
  const published: string[] = [];
  events.subscribe(EventName.REPLY_SENT, async () => void published.push(EventName.REPLY_SENT));
  events.subscribe(EventName.REPLY_FAILED, async ({ outcome }) => void published.push(outcome));
  const replies = new ReplyService(
    new FixedIntentClassifier(Intent.UNKNOWN),
    new Map(),
    new TemplateReply(MessageText.from("reply")),
  );
  const handler = new IncomingMessageHandler({
    replies,
    sender,
    history: new InMemoryMessageLog(),
    pacer: new ImmediatePacer(),
    events,
    logger,
    activity,
    typing: new TypingIndicator(activity, logger),
  });
  return { handler, published, logger, activity };
}

describe("IncomingMessageHandler", () => {
  it("sends one reply and publishes reply.sent", async () => {
    const sender = new RecordingMessageSender();
    const { handler, published } = buildHandler(sender);

    const outcome = await handler.handle(makeIncomingMessage());

    expect(outcome).toBe(ReplyOutcome.SENT);
    expect(sender.sent.map((message) => message.text.value)).toEqual(["reply"]);
    expect(published).toEqual([EventName.REPLY_SENT]);
  });

  it("does not reply twice to the same message", async () => {
    const sender = new RecordingMessageSender();
    const { handler } = buildHandler(sender);

    await handler.handle(makeIncomingMessage());
    const outcome = await handler.handle(makeIncomingMessage());

    expect(outcome).toBe(ReplyOutcome.DUPLICATE);
    expect(sender.sent).toHaveLength(1);
  });

  it("reports not_sent when the sender knows nothing went out", async () => {
    const { handler, published } = buildHandler(new ThrowingMessageSender(new MessageNotSent("offline")));

    const outcome = await handler.handle(makeIncomingMessage());

    expect(outcome).toBe(ReplyOutcome.NOT_SENT);
    expect(published).toEqual([ReplyOutcome.NOT_SENT]);
  });

  it("reports unconfirmed on unexpected errors and does not retry", async () => {
    const { handler, published } = buildHandler(new ThrowingMessageSender(new Error("timeout")));

    const first = await handler.handle(makeIncomingMessage());
    const second = await handler.handle(makeIncomingMessage());

    expect(first).toBe(ReplyOutcome.UNCONFIRMED);
    expect(second).toBe(ReplyOutcome.DUPLICATE);
    expect(published).toEqual([ReplyOutcome.UNCONFIRMED]);
  });

  it("never logs the full chat id", async () => {
    const { handler, logger } = buildHandler(new ThrowingMessageSender(new Error("timeout")));

    await handler.handle(makeIncomingMessage());

    expect(JSON.stringify(logger.entries)).not.toContain("584121234567");
  });

  describe("acting like a person", () => {
    afterEach(() => vi.useRealTimers());

    it("reads the message, shows typing while replying, then stops typing", async () => {
      const activity = new RecordingChatActivity();
      const sender = new RecordingMessageSender();
      const original = sender.send.bind(sender);
      sender.send = async (reply: OutgoingMessage) => {
        activity.signals.push("send");
        return original(reply);
      };
      const { handler } = buildHandler(sender, activity);

      await handler.handle(makeIncomingMessage("hola", "M-7"));

      const chat = "584121234567@s.whatsapp.net";
      expect(activity.signals).toEqual(["read:M-7", `typing:${chat}`, "send", `paused:${chat}`]);
    });

    it("still replies when the read or typing signals fail", async () => {
      const activity = new RecordingChatActivity();
      activity.shouldFail = true;
      const sender = new RecordingMessageSender();
      const { handler, logger } = buildHandler(sender, activity);

      expect(await handler.handle(makeIncomingMessage())).toBe(ReplyOutcome.SENT);
      expect(sender.sent).toHaveLength(1);
      expect(logger.entries.some((entry) => entry.message === "Chat activity signal failed")).toBe(true);
    });

    it("keeps showing typing while the model takes long", async () => {
      vi.useFakeTimers();
      const activity = new RecordingChatActivity();
      const indicator = new TypingIndicator(activity, new SilentLogger(), 10_000);
      const chat = makeIncomingMessage().chatId;

      const done = indicator.around(chat, () => new Promise((resolve) => setTimeout(resolve, 25_000)));
      await vi.advanceTimersByTimeAsync(25_000);
      await done;

      expect(activity.signals.filter((signal) => signal.startsWith("typing"))).toHaveLength(3);
      expect(activity.signals.at(-1)).toMatch(/^paused/);
    });

    it("does not mark a duplicate as read again", async () => {
      const activity = new RecordingChatActivity();
      const { handler } = buildHandler(new RecordingMessageSender(), activity);

      await handler.handle(makeIncomingMessage("hola", "SAME"));
      await handler.handle(makeIncomingMessage("hola", "SAME"));

      expect(activity.signals.filter((signal) => signal.startsWith("read"))).toEqual(["read:SAME"]);
    });
  });
});
