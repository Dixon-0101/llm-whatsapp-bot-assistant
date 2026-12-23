import { describe, expect, it } from "vitest";
import { EventName } from "../../src/application/events/event_name.js";
import { InMemoryEventBus } from "../../src/infrastructure/events/in_memory_event_bus.js";
import { SilentLogger } from "../fakes/silent_logger.js";

describe("InMemoryEventBus", () => {
  it("delivers the payload to every subscriber", async () => {
    const bus = new InMemoryEventBus(new SilentLogger());
    const received: string[] = [];
    bus.subscribe(EventName.REPLY_SENT, async ({ messageId }) => void received.push(`a:${messageId}`));
    bus.subscribe(EventName.REPLY_SENT, async ({ messageId }) => void received.push(`b:${messageId}`));

    await bus.publish(EventName.REPLY_SENT, { messageId: "M1" });

    expect(received).toEqual(["a:M1", "b:M1"]);
  });

  it("keeps delivering when one subscriber fails and logs the failure", async () => {
    const logger = new SilentLogger();
    const bus = new InMemoryEventBus(logger);
    const received: string[] = [];
    bus.subscribe(EventName.REPLY_SENT, async () => {
      throw new Error("boom");
    });
    bus.subscribe(EventName.REPLY_SENT, async ({ messageId }) => void received.push(messageId));

    await bus.publish(EventName.REPLY_SENT, { messageId: "M1" });

    expect(received).toEqual(["M1"]);
    expect(logger.entries.filter((entry) => entry.level === "error")).toHaveLength(1);
  });

  it("delivers to subscribers one after another, in subscription order", async () => {
    const bus = new InMemoryEventBus(new SilentLogger());
    const steps: string[] = [];
    bus.subscribe(EventName.REPLY_SENT, async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      steps.push("slow first");
    });
    bus.subscribe(EventName.REPLY_SENT, async () => void steps.push("second"));

    await bus.publish(EventName.REPLY_SENT, { messageId: "M1" });

    expect(steps).toEqual(["slow first", "second"]);
  });

  it("ignores events with no subscribers", async () => {
    const bus = new InMemoryEventBus(new SilentLogger());
    await expect(bus.publish(EventName.REPLY_SENT, { messageId: "M1" })).resolves.toBeUndefined();
  });
});
