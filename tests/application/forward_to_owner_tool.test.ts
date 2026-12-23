import { describe, expect, it } from "vitest";
import { ScriptedChatModel } from "../fakes/scripted_chat_model.js";
import { buildAssistantHarness } from "../support/assistant_harness.js";
import { TEST_NOW } from "../support/debt_fixtures_clock.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";
import { OWNER_PHONE } from "../support/owner_harness.js";

const OWNER_JID = `${OWNER_PHONE}@s.whatsapp.net`;
const forward = (summary: string) => new ScriptedChatModel([{ name: "forward_to_owner", args: { summary } }]);

describe("ForwardToOwnerTool", () => {
  it("sends the owner the customer's name, full phone and request", async () => {
    const model = forward("Quiere 2 cajas de productos para el sábado");
    const { assistant, owner, sender } = buildAssistantHarness(model);
    await owner.say("cliente 04241112233 Maria");

    await assistant.buildReply(makeIncomingMessage("quiero 2 cajas", "M1", "584241112233"));

    expect(sender.textsTo(OWNER_JID)).toEqual(["📩 Maria (+584241112233): Quiere 2 cajas de productos para el sábado"]);
    expect(model.toolResults[0]).toEqual({ forwarded: true });
  });

  it("lets a few different requests through, but not a flood: 3 notices per chat every 10 minutes", async () => {
    let now = TEST_NOW;
    const model = forward("Pregunta por precios");
    const { assistant, sender } = buildAssistantHarness(model, { now: () => now });

    for (const id of ["M1", "M2", "M3", "M4"]) {
      await assistant.buildReply(makeIncomingMessage("precio?", id, "584241112233"));
    }
    now = new Date(TEST_NOW.getTime() + 10 * 60 * 1000 + 1);
    await assistant.buildReply(makeIncomingMessage("precio???", "M5", "584241112233"));

    expect(sender.textsTo(OWNER_JID)).toHaveLength(4);
    expect(model.toolResults[3]).toMatchObject({ error: expect.stringContaining("Not sent"), outcome: expect.stringContaining("FAILED") });
  });
});
