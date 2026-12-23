import { describe, expect, it } from "vitest";
import { ToolBox } from "../../src/application/agent/tool_box.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

const definition = { name: "do_it", description: "x", parameters: { type: "object", properties: {} } };

describe("ToolBox", () => {
  it("marks every error result as FAILED so the model never says it was done", async () => {
    const box = new ToolBox([
      { definition, changesData: true, execute: async () => ({ error: "Missing amount." }) },
    ], makeIncomingMessage("x", "M"));

    expect(await box.run("do_it", {})).toEqual({
      error: "Missing amount.",
      outcome: "FAILED: nothing was done. Do not say it was done, nor that you told the owner unless a tool did it or says so. To retry, call the tool again now (never promise to try later); otherwise ask for what is missing or explain what failed.",
    });
  });

  it("leaves successful results as they are", async () => {
    const box = new ToolBox([{ definition, changesData: false, execute: async () => ({ ok: true }) }], makeIncomingMessage("x", "M"));

    expect(await box.run("do_it", {})).toEqual({ ok: true });
  });
});
