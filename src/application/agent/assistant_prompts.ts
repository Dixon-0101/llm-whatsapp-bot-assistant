/** Instrucciones de sistema por rol, ya con el nombre de la asistente, del comercio y de la dueña. */
export interface AssistantPrompts {
  // Marcador {speaker_line}: quién escribe (la dueña u otra persona autorizada).
  readonly owner: string;
  readonly customer: string;
  // Se agrega al final de cada instrucción; marcador {date}.
  readonly todayLine: string;
  // Para la dueña misma.
  readonly ownerSpeakerLine: string;
  // Para otra persona autorizada; marcador {speaker}.
  readonly delegateSpeakerLine: string;
  // Mensaje que responde citando otro; marcadores {quoted} {text}.
  readonly quotedMessage: string;
  // Texto transcrito de una nota de voz; marcador {text}.
  readonly voiceNote: string;
  // Mensaje con un video (el modelo no lo ve, pero sabe que vino); marcador {text}.
  readonly videoAttached: string;
}
