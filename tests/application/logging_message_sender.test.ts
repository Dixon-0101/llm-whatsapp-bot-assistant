import { describe, expect, it } from "vitest";
import { LoggingMessageSender } from "../../src/application/history/logging_message_sender.js";
import { ChatId } from "../../src/domain/chat_id.js";
import { MessageText } from "../../src/domain/message_text.js";
import { OutgoingMessage } from "../../src/domain/outgoing_message.js";
import { InMemoryMessageLog } from "../fakes/in_memory_message_log.js";
import { RecordingMessageSender } from "../fakes/recording_message_sender.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { ThrowingMessageSender } from "../fakes/throwing_message_sender.js";

const MESSAGE = new OutgoingMessage(ChatId.from("584241112233@s.whatsapp.net"), MessageText.from("hola"));

describe("LoggingMessageSender", () => {
  it("records what was sent in the history", async () => {
    const history = new InMemoryMessageLog();
    const sender = new LoggingMessageSender(new RecordingMessageSender(), history, new SilentLogger());

    const sent = await sender.send(MESSAGE);

    expect(history.outbound).toEqual([{ message: MESSAGE, sent }]);
  });

  it("does not record messages that failed to send", async () => {
    const history = new InMemoryMessageLog();
    const sender = new LoggingMessageSender(new ThrowingMessageSender(new Error("offline")), history, new SilentLogger());

    await expect(sender.send(MESSAGE)).rejects.toThrow("offline");
    expect(history.outbound).toEqual([]);
  });

  it("still reports the message as sent when the history fails", async () => {
    const history = new InMemoryMessageLog();
    history.shouldFailOutbound = true;
    const logger = new SilentLogger();
    const sender = new LoggingMessageSender(new RecordingMessageSender(), history, logger);

    await expect(sender.send(MESSAGE)).resolves.toBeDefined();
    expect(logger.entries.some((entry) => entry.message === "Could not record outbound message")).toBe(true);
  });
});
