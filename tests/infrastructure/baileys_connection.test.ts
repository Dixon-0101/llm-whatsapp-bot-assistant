import { DisconnectReason } from "baileys";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectionLossKind } from "../../src/application/events/connection_loss_kind.js";
import { EventName } from "../../src/application/events/event_name.js";
import { WhatsAppNotConnected } from "../../src/infrastructure/whatsapp/whatsapp_not_connected.js";
import { InMemoryEventBus } from "../../src/infrastructure/events/in_memory_event_bus.js";
import { BaileysConnection } from "../../src/infrastructure/whatsapp/baileys_connection.js";
import { DisconnectPolicy } from "../../src/infrastructure/whatsapp/disconnect_policy.js";
import { ExponentialBackoff } from "../../src/infrastructure/whatsapp/exponential_backoff.js";
import { FakeSocketFactory } from "../fakes/fake_socket_factory.js";
import { SilentLogger } from "../fakes/silent_logger.js";

const MAX_ATTEMPTS = 2;
const BASE_DELAY_MS = 1000;

function buildConnection() {
  const logger = new SilentLogger();
  const events = new InMemoryEventBus(logger);
  const sockets = new FakeSocketFactory();
  const losses: string[] = [];
  events.subscribe(EventName.CONNECTION_LOST, async ({ kind }) => void losses.push(kind));
  const connection = new BaileysConnection(MAX_ATTEMPTS, {
    sockets,
    listeners: [],
    qrPresenter: { present: vi.fn() },
    backoff: new ExponentialBackoff({ baseDelayMs: BASE_DELAY_MS, maxDelayMs: 60_000 }, () => 0.5),
    disconnects: new DisconnectPolicy(),
    events,
    logger,
  });
  return { connection, sockets, losses };
}

describe("BaileysConnection", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("exposes the socket only while the connection is open", async () => {
    const { connection, sockets } = buildConnection();
    await connection.start();
    expect(() => connection.getOpenSocket()).toThrow(WhatsAppNotConnected);

    sockets.latest().emitOpen();

    expect(connection.getOpenSocket()).toBe(sockets.latest());
  });

  it("reconnects after a temporary drop waiting the backoff delay", async () => {
    const { connection, sockets } = buildConnection();
    await connection.start();

    sockets.latest().emitClose(DisconnectReason.connectionLost);
    await vi.advanceTimersByTimeAsync(BASE_DELAY_MS - 1);
    expect(sockets.created).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(sockets.created).toHaveLength(2);
  });

  it("waits longer on each consecutive failure", async () => {
    const { connection, sockets } = buildConnection();
    await connection.start();

    sockets.latest().emitClose(DisconnectReason.connectionLost);
    await vi.advanceTimersByTimeAsync(BASE_DELAY_MS);
    sockets.latest().emitClose(DisconnectReason.connectionLost);
    await vi.advanceTimersByTimeAsync(BASE_DELAY_MS);
    expect(sockets.created).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(BASE_DELAY_MS);

    expect(sockets.created).toHaveLength(3);
  });

  it("gives up after the maximum attempts and publishes connection.lost", async () => {
    const { connection, sockets, losses } = buildConnection();
    await connection.start();

    for (let attempt = 0; attempt <= MAX_ATTEMPTS; attempt++) {
      sockets.latest().emitClose(DisconnectReason.connectionLost);
      await vi.runAllTimersAsync();
    }

    expect(losses).toEqual([ConnectionLossKind.RECONNECT_EXHAUSTED]);
    expect(sockets.created).toHaveLength(MAX_ATTEMPTS + 1);
  });

  it("resets the attempt count once the connection opens again", async () => {
    const { connection, sockets, losses } = buildConnection();
    await connection.start();

    for (let cycle = 0; cycle < MAX_ATTEMPTS * 2; cycle++) {
      sockets.latest().emitClose(DisconnectReason.connectionLost);
      await vi.runAllTimersAsync();
      sockets.latest().emitOpen();
    }

    expect(losses).toEqual([]);
  });

  it.each([
    [DisconnectReason.loggedOut, ConnectionLossKind.LOGGED_OUT],
    [DisconnectReason.forbidden, ConnectionLossKind.BANNED],
    [DisconnectReason.connectionReplaced, ConnectionLossKind.REPLACED],
  ])("does not reconnect on status %i and reports %s", async (statusCode, kind) => {
    const { connection, sockets, losses } = buildConnection();
    await connection.start();

    sockets.latest().emitClose(statusCode);
    await vi.runAllTimersAsync();

    expect(losses).toEqual([kind]);
    expect(sockets.created).toHaveLength(1);
  });

  it("does not reconnect after a deliberate stop", async () => {
    const { connection, sockets } = buildConnection();
    await connection.start();

    await connection.stop();
    sockets.latest().emitClose(DisconnectReason.connectionClosed);
    await vi.runAllTimersAsync();

    expect(sockets.latest().isEnded).toBe(true);
    expect(sockets.created).toHaveLength(1);
  });
});
