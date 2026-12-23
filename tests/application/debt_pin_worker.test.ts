import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DebtPinService } from "../../src/application/debt/debt_pin_service.js";
import { EventName } from "../../src/application/events/event_name.js";
import { InMemoryEventBus } from "../../src/infrastructure/events/in_memory_event_bus.js";
import { DebtPinWorker } from "../../src/workers/debt_pin_worker.js";
import { SilentLogger } from "../fakes/silent_logger.js";

describe("DebtPinWorker", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function setUp() {
    const events = new InMemoryEventBus(new SilentLogger());
    const refreshed: string[] = [];
    const pins = { refresh: async (customerId: string) => void refreshed.push(customerId) } as unknown as DebtPinService;
    new DebtPinWorker(events, pins, 90_000, new SilentLogger()).start();
    return { events, refreshed };
  }

  it("refreshes right away on a normal change", async () => {
    const { events, refreshed } = await setUp();

    await events.publish(EventName.DEBT_CHANGED, { customerId: "maria" });

    expect(refreshed).toEqual(["maria"]);
  });

  it("waits after a payment reversal, and a restoration in that time refreshes once (nothing changes for the customer)", async () => {
    const { events, refreshed } = await setUp();

    await events.publish(EventName.DEBT_CHANGED, { customerId: "maria", reversal: true });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refreshed).toEqual([]);
    await events.publish(EventName.DEBT_CHANGED, { customerId: "maria" }); // restaurado: «ahora sí lo encontré»
    await vi.advanceTimersByTimeAsync(120_000);

    expect(refreshed).toEqual(["maria"]);
  });

  it("refreshes after the wait if the reversal stands", async () => {
    const { events, refreshed } = await setUp();

    await events.publish(EventName.DEBT_CHANGED, { customerId: "maria", reversal: true });
    await vi.advanceTimersByTimeAsync(90_000);

    expect(refreshed).toEqual(["maria"]);
  });
});
