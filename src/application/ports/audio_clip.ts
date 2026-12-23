/** Audio a transcribir: los bytes tal como llegaron (p. ej. OGG/Opus de WhatsApp). */
export interface AudioClip {
  readonly data: Uint8Array;
  readonly mimeType: string;
}
