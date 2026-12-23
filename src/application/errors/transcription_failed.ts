/** La transcripción no se pudo hacer (servicio caído, audio ilegible, respuesta vacía). Sin datos personales. */
export class TranscriptionFailed extends Error {
  constructor(reason: string) {
    super(`Transcription failed: ${reason}`);
    this.name = new.target.name;
  }
}
