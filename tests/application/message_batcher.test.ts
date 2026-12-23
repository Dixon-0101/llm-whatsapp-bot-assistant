import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IncomingMessageHandler } from "../../src/application/incoming_message_handler.js";
import { MessageBatcher } from "../../src/application/message_batcher.js";
import { ReplyOutcome } from "../../src/application/reply/reply_outcome.js";
import { IncomingMessage } from "../../src/domain/incoming_message.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

const PHOTO = { data: new Uint8Array([1]), mimeType: "image/jpeg" };

describe("MessageBatcher", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setUp() {
    const received: string[] = [];
    const replied: IncomingMessage[] = [];
    const handler = {
      receive: async (message: IncomingMessage) => {
        if (received.includes(message.id)) {
          return false;
        }
        received.push(message.id);
        return true;
      },
      reply: async (message: IncomingMessage) => { replied.push(message); return ReplyOutcome.SENT; },
    } as unknown as IncomingMessageHandler;
    const batcher = new MessageBatcher(handler, { quietMs: 4000, maxWaitMs: 20_000 }, new SilentLogger(), () => Date.now());
    return { batcher, received, replied };
  }

  it("answers «agrega esta foto» + the photo once, with the text and the photo together", async () => {
    const { batcher, received, replied } = setUp();

    await batcher.push(makeIncomingMessage("Agrega ésta foto", "T1", "584140000001"));
    await vi.advanceTimersByTimeAsync(2500);
    await batcher.push(new IncomingMessage({ ...makeIncomingMessage("[imagen sin texto]", "P1", "584140000001"), image: PHOTO }));
    expect(received).toEqual(["T1", "P1"]);
    await vi.advanceTimersByTimeAsync(3999);
    expect(replied).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(replied).toHaveLength(1);
    expect(replied[0]).toMatchObject({ id: "P1", mergedIds: ["T1"], image: PHOTO });
    expect(replied[0].text.value).toBe("Agrega ésta foto\n[imagen sin texto]");
  });

  it("someone writing every second for a minute gets a reply every ~20 s, not one per message", async () => {
    const { batcher, replied } = setUp();

    for (let second = 0; second < 60; second++) {
      await batcher.push(makeIncomingMessage(`mensaje ${second}`, `M${second}`, "584241112233"));
      await vi.advanceTimersByTimeAsync(1000);
    }
    await vi.advanceTimersByTimeAsync(4000);

    expect(replied.length).toBe(3);
    expect(replied.flatMap((message) => [...message.mergedIds, message.id])).toHaveLength(60);
  });

  it("a single message is answered as is after the quiet time, and chats do not wait for each other", async () => {
    const { batcher, replied } = setUp();

    await batcher.push(makeIncomingMessage("hola", "A1", "584241112233"));
    await batcher.push(makeIncomingMessage("buenas", "B1", "584169990000"));
    await vi.advanceTimersByTimeAsync(4000);

    expect(replied.map((message) => [message.id, message.mergedIds])).toEqual([["A1", []], ["B1", []]]);
  });

  it("ignores a duplicate delivery of the same message", async () => {
    const { batcher, replied } = setUp();
    const message = makeIncomingMessage("hola", "A1", "584241112233");

    await batcher.push(message);
    await batcher.push(message);
    await vi.advanceTimersByTimeAsync(4000);

    expect(replied).toHaveLength(1);
    expect(replied[0].mergedIds).toEqual([]);
  });
});
