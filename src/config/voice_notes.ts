import { VoiceNoteProblem } from "../domain/voice_note_problem.js";

/** Respuestas cuando una nota de voz no se puede usar. Marcador: {minutes}. */
export const VOICE_NOTE_PROBLEM_TEXTS: Readonly<Record<VoiceNoteProblem, string>> = {
  [VoiceNoteProblem.TOO_LONG]:
    "Uy, esa nota de voz es muy larga para mí 😅. ¿Me la mandas en partes de menos de {minutes} minutos, o me lo escribes?",
  [VoiceNoteProblem.UNREADABLE]: "No pude escuchar bien tu nota de voz 🙏. ¿Me la repites o me lo escribes?",
  [VoiceNoteProblem.DISABLED]: "Por ahora no puedo escuchar notas de voz 🙏. ¿Me lo escribes, por fa?",
};

/** Texto que queda en el historial en lugar de una nota de voz que no se pudo transcribir. */
export const UNREADABLE_VOICE_NOTE_PLACEHOLDER = "[nota de voz sin transcribir]";

/** Palabras que ayudan a transcribir (además de los apodos de los clientes). Marcadores: {assistant} {business} {owner}. */
export const TRANSCRIPTION_HINT_TEMPLATES = [
  "{business}", "{assistant}", "{owner}", "abono", "abonar", "venta", "deuda", "saldo",
  "dólares", "bolívares", "euros", "Pago Móvil", "productos",
] as const;
