import { describe, expect, it } from "vitest";
import { ConnectionLossKind } from "../../src/application/events/connection_loss_kind.js";
import { EventName } from "../../src/application/events/event_name.js";
import { buildConnectionAlerts } from "../../src/config/connection_alerts.js";
import { InMemoryEventBus } from "../../src/infrastructure/events/in_memory_event_bus.js";
import { ConnectionAlertWorker } from "../../src/workers/connection_alert_worker.js";
import { RecordingNotifier } from "../fakes/recording_notifier.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { ThrowingNotifier } from "../fakes/throwing_notifier.js";

function setUp(notifier: RecordingNotifier | ThrowingNotifier) {
  const logger = new SilentLogger();
  const events = new InMemoryEventBus(logger);
  new ConnectionAlertWorker(events, notifier, buildConnectionAlerts("Tienda Demo"), logger).start();
  return { events, logger };
}

describe("ConnectionAlertWorker", () => {
  it("sends the alert for the kind of loss, naming the business", async () => {
    const notifier = new RecordingNotifier();
    const { events } = setUp(notifier);

    await events.publish(EventName.CONNECTION_LOST, { kind: ConnectionLossKind.BANNED, detail: "403" });

    expect(notifier.alerts).toHaveLength(1);
    expect(notifier.alerts[0].text).toContain("[Tienda Demo]");
    expect(notifier.alerts[0].text).toContain("baneo");
  });

  it("logs and continues when the alert cannot be delivered", async () => {
    const { events, logger } = setUp(new ThrowingNotifier());

    await events.publish(EventName.CONNECTION_LOST, { kind: ConnectionLossKind.LOGGED_OUT, detail: "401" });

    expect(logger.entries.some((entry) => entry.message === "Alert delivery failed")).toBe(true);
  });
});

describe("buildConnectionAlerts", () => {
  it("has an alert for every kind of loss", () => {
    const alerts = buildConnectionAlerts("X");
    for (const kind of Object.values(ConnectionLossKind)) {
      expect(alerts[kind].text).toContain("[X]");
    }
  });
});
