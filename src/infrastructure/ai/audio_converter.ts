/** Convierte audio de cualquier formato (OGG/Opus de WhatsApp, mp3, m4a…) a WAV. */
export interface AudioConverter {
  toWav(audio: Uint8Array): Promise<Uint8Array>;
}
