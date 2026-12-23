import { describe, expect, it } from "vitest";
import { MessageCustomerTool } from "../../src/application/agent/tools/message_customer_tool.js";
import { CustomerFinder } from "../../src/application/commands/customer_finder.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { OWNER_TEXTS } from "../../src/config/owner_texts.js";
import { RecordingMessageSender } from "../fakes/recording_message_sender.js";
import { buildOwnerHarness } from "../support/owner_harness.js";

describe("MessageCustomerTool", () => {
  it("writes to the customer's chat what the owner asked, and says so when the nickname is unknown", async () => {
    const owner = buildOwnerHarness();
    await owner.say("cliente 584241112233 Maria");
    const sender = new RecordingMessageSender();
    const tool = new MessageCustomerTool(TOOL_DEFINITIONS.messageCustomer,
      new CustomerFinder(owner.customers, OWNER_TEXTS.unknownCustomer), sender);

    expect(await tool.execute({ nickname: "maria", text: "Solo nos quedan 40 Cuadernos, ¿te anoto las 40?" }))
      .toEqual({ sent: true, to: "Maria" });
    expect(sender.textsTo("584241112233@s.whatsapp.net")).toEqual(["Solo nos quedan 40 Cuadernos, ¿te anoto las 40?"]);
    expect(await tool.execute({ nickname: "pedro", text: "hola" })).toMatchObject({ result: expect.stringContaining("No conozco") });
    expect(await tool.execute({ nickname: "maria", text: "" })).toMatchObject({ error: expect.any(String) });
  });
});
