import { describe, expect, it } from "vitest";
import { OwnerPromiseGuard } from "../../src/application/agent/owner_promise_guard.js";
import { ToolBox } from "../../src/application/agent/tool_box.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { ownerPromiseSettings } from "../../src/config/assistant_prompts.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

function setUp() {
  const forwarded: string[] = [];
  const tools = new ToolBox([{
    definition: TOOL_DEFINITIONS.forwardToOwner, changesData: true,
    execute: async (args) => { forwarded.push(String(args.summary)); return { forwarded: true }; },
  }], makeIncomingMessage("¿se podría ver mejor?", "M"));
  return { tools, forwarded, guard: new OwnerPromiseGuard(ownerPromiseSettings("Ana"), new SilentLogger()) };
}

describe("OwnerPromiseGuard", () => {
  it.each([
    "¡Claro! Le voy a pedir a Ana que nos pase más fotos. En cuanto me responda te aviso.",
    "Le voy a preguntar a Ana si tiene más fotos, y ella te responderá por aquí.",
    "Claro, ¡déjame preguntarle a Ana si tiene más fotos! En un momento te responde.",
    "Le consultaré a Ana y te aviso.",
  ])("tells the owner when the reply promised it and no tool did: %s", async (reply) => {
    const { tools, forwarded, guard } = setUp();

    await guard.keep("¿se podría ver mejor?", reply, tools);

    expect(forwarded).toEqual([expect.stringContaining("El cliente escribió: «¿se podría ver mejor?»")]);
  });

  it.each([
    "Si quieres, le pregunto a Ana si tiene más fotos.",
    "¿Quieres que le consulte a Ana?",
    "Esa es la foto que tenemos por ahora. ¿Te anoto algunas?",
    "Solo me quedan 10. ¿Te anoto las 10? También le avisé a Ana de tu pedido de 15.",
    "Se lo acabo de consultar a Ana y te confirma ella en un ratito.",
    "¿Te anoto las Cuadernos, o prefieres que le avise algo a Ana? 💛",
    "Al principio te dije que no tenía tu nombre y hasta te ofrecí preguntarle a Ana; después me corregí.",
    "¿Te lo dejo anotado? Dime cómo te llamas y le paso el dato a Ana 💛",
  ])("does nothing for offers or replies without a promise: %s", async (reply) => {
    const { tools, forwarded, guard } = setUp();

    await guard.keep("x", reply, tools);

    expect(forwarded).toEqual([]);
  });

  it("does nothing if the tool was already used in this message", async () => {
    const { tools, forwarded, guard } = setUp();
    await tools.run("forward_to_owner", { summary: "ya avisado" });

    await guard.keep("x", "Le acabo de avisar a Ana.", tools);

    expect(forwarded).toEqual(["ya avisado"]);
  });
});
