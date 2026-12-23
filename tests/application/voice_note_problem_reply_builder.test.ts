import { describe, expect, it } from "vitest";
import { VoiceNoteProblemReplyBuilder } from "../../src/application/reply/voice_note_problem_reply_builder.js";
import { IncomingMessage } from "../../src/domain/incoming_message.js";
import { MessageText } from "../../src/domain/message_text.js";
import { OutgoingMessage } from "../../src/domain/outgoing_message.js";
import { VoiceNoteProblem } from "../../src/domain/voice_note_problem.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

const TEXTS = {
  [VoiceNoteProblem.TOO_LONG]: "muy larga",
  [VoiceNoteProblem.UNREADABLE]: "no te escuché",
  [VoiceNoteProblem.DISABLED]: "no escucho audios",
};
let innerCalls = 0;
const inner = {
  buildReply: async (message: IncomingMessage) => {
    innerCalls += 1;
    return new OutgoingMessage(message.chatId, MessageText.from("respuesta normal"));
  },
};
const builder = new VoiceNoteProblemReplyBuilder(inner, TEXTS);

describe("VoiceNoteProblemReplyBuilder", () => {
  it.each(Object.values(VoiceNoteProblem))("answers %s voice notes with its fixed text, without the model", async (problem) => {
    innerCalls = 0;
    const message = new IncomingMessage({ ...makeIncomingMessage("[nota de voz]"), isVoiceNote: true, voiceNoteProblem: problem });

    expect((await builder.buildReply(message)).text.value).toBe(TEXTS[problem]);
    expect(innerCalls).toBe(0);
  });

  it("lets transcribed voice notes and texts through", async () => {
    const transcribed = new IncomingMessage({ ...makeIncomingMessage("hola"), isVoiceNote: true });
    expect((await builder.buildReply(transcribed)).text.value).toBe("respuesta normal");
  });
});
