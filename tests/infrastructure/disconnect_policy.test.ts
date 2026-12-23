import { DisconnectReason } from "baileys";
import { describe, expect, it } from "vitest";
import { ConnectionLossKind } from "../../src/application/events/connection_loss_kind.js";
import { DisconnectPolicy } from "../../src/infrastructure/whatsapp/disconnect_policy.js";

const policy = new DisconnectPolicy();

describe("DisconnectPolicy", () => {
  it.each([
    [DisconnectReason.loggedOut, ConnectionLossKind.LOGGED_OUT],
    [DisconnectReason.multideviceMismatch, ConnectionLossKind.LOGGED_OUT],
    [DisconnectReason.forbidden, ConnectionLossKind.BANNED],
    [DisconnectReason.connectionReplaced, ConnectionLossKind.REPLACED],
  ])("treats status %i as a permanent loss (%s)", (statusCode, kind) => {
    expect(policy.permanentLossFor(statusCode)).toBe(kind);
  });

  it.each([
    // 500 lo usa Baileys como valor por defecto en stream:error (acks de media, etc.): no es un cierre real.
    DisconnectReason.badSession,
    DisconnectReason.connectionClosed,
    DisconnectReason.connectionLost,
    DisconnectReason.restartRequired,
    DisconnectReason.unavailableService,
    undefined,
  ])("reconnects on status %s", (statusCode) => {
    expect(policy.permanentLossFor(statusCode)).toBeNull();
  });
});
