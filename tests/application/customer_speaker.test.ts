import { describe, expect, it } from "vitest";
import { CustomerSpeaker } from "../../src/application/agent/customer_speaker.js";
import { CUSTOMER_SPEAKER_TEXTS } from "../../src/config/assistant_prompts.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";
import { buildOwnerHarness } from "../support/owner_harness.js";

describe("CustomerSpeaker", () => {
  it("tells the model the registered customer's name, or that the sender is not registered", async () => {
    const owner = buildOwnerHarness();
    await owner.say("cliente 584241112233 Maria");
    const speaker = new CustomerSpeaker(owner.customers, CUSTOMER_SPEAKER_TEXTS);

    expect(await speaker.lineFor(makeIncomingMessage("¿cómo me llamo?", "M1", "584241112233"))).toContain("Te escribe Maria, cliente registrado");
    expect(await speaker.lineFor(makeIncomingMessage("hola", "M2", "584169990000"))).toContain("no está registrado");
  });
});
